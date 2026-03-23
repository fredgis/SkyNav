"""Configuration loader using pydantic-settings and YAML fleet definitions."""

from __future__ import annotations

import os
import random
from pathlib import Path

import yaml
from pydantic_settings import BaseSettings

from simulator.models import (
    LAUNCH_SITES,
    BalloonConfig,
    FleetConfig,
)
from simulator.publisher import ConsolePublisher, Publisher

# French name pool for dynamically generated balloons
_EXTRA_NAMES = [
    "Château Volant",
    "Vent d'Ouest",
    "Ciel de Loire",
    "Aurore Dorée",
    "Nuage d'Argent",
    "Flamme Royale",
    "Éclat du Matin",
    "Brise Légère",
    "Horizon Bleu",
    "Rêve du Ciel",
    "Perle du Val",
    "Étoile Filante",
    "Soleil Levant",
    "Plume d'Or",
    "Mistral Doux",
    "Azur Céleste",
    "Rayon de Lune",
]

_ENVELOPE_TYPES = [
    "Cameron A-180",
    "Ultramagic S-130",
    "Kubicek BB22",
    "Lindstrand LBL 260A",
]

_PILOT_NAMES = [
    "Marie Dupont",
    "Pierre Martin",
    "Claire Moreau",
    "Luc Bernard",
    "Élise Fournier",
    "Hugo Girard",
    "Camille Petit",
    "Théo Laurent",
]

DEFAULT_FLEET_YAML = Path(__file__).resolve().parent.parent / "config" / "fleet.yaml"


class SimulatorSettings(BaseSettings):
    """Reads SKYNAV_* environment variables."""

    model_config = {"env_prefix": "SKYNAV_"}

    eventhub_connection_string: str | None = None
    eventhub_name: str | None = None
    scenario: str = "normal"
    fleet_size: int | None = None
    emit_interval: float = 5.0


def load_fleet_yaml(path: Path = DEFAULT_FLEET_YAML) -> list[BalloonConfig]:
    """Load balloon configs from a YAML file."""
    with open(path, encoding="utf-8") as f:
        data = yaml.safe_load(f)
    return [BalloonConfig(**b) for b in data["balloons"]]


def _generate_extra_balloons(count: int, start_index: int) -> list[BalloonConfig]:
    """Generate additional balloons beyond what fleet.yaml provides."""
    sites = list(LAUNCH_SITES.keys())
    extra: list[BalloonConfig] = []
    for i in range(count):
        idx = start_index + i
        extra.append(
            BalloonConfig(
                balloon_id=f"B-{idx:03d}",
                name=_EXTRA_NAMES[i % len(_EXTRA_NAMES)],
                envelope_type=_ENVELOPE_TYPES[i % len(_ENVELOPE_TYPES)],
                max_passengers=4 + (i % 5),
                propane_capacity_kg=60.0 + (i % 4) * 10.0,
                launch_site=sites[i % len(sites)],
                pilot_name=_PILOT_NAMES[i % len(_PILOT_NAMES)],
            )
        )
    return extra


def load_config(fleet_yaml_path: Path = DEFAULT_FLEET_YAML) -> FleetConfig:
    """Build FleetConfig from YAML + environment variables."""
    settings = SimulatorSettings()
    yaml_balloons = load_fleet_yaml(fleet_yaml_path)

    balloons: list[BalloonConfig]
    if settings.fleet_size is not None:
        if settings.fleet_size <= 0:
            raise ValueError(f"SKYNAV_FLEET_SIZE must be >= 1, got {settings.fleet_size}")
        if settings.fleet_size <= len(yaml_balloons):
            balloons = yaml_balloons[: settings.fleet_size]
        else:
            extra_count = settings.fleet_size - len(yaml_balloons)
            balloons = yaml_balloons + _generate_extra_balloons(
                extra_count, start_index=len(yaml_balloons) + 1
            )
    else:
        balloons = yaml_balloons

    return FleetConfig(
        balloons=balloons,
        emit_interval_s=settings.emit_interval,
        scenario=settings.scenario,
        event_hub_connection_string=settings.eventhub_connection_string,
        event_hub_name=settings.eventhub_name,
    )


def create_publisher(config: FleetConfig) -> Publisher:
    """Factory: returns ConsolePublisher or EventHubPublisher based on config."""
    if config.event_hub_connection_string:
        # Lazy import to avoid requiring azure-eventhub when in console mode
        from simulator.eventhub_publisher import EventHubPublisher

        return EventHubPublisher(
            connection_string=config.event_hub_connection_string,
            eventhub_name=config.event_hub_name or "",
        )
    return ConsolePublisher()


def compute_flight_profiles(
    balloon_count: int,
    sim_duration_s: float = 7200.0,
    cruise_altitude_range: tuple[float, float] = (300.0, 600.0),
) -> list[dict[str, float]]:
    """Compute staggered launch delays, cruise durations, and cruise altitudes for a fleet.

    Returns a list of dicts with keys: launch_delay_s, cruise_duration_s,
    propane_burn_multiplier, cruise_altitude_m. Designed so all balloons land within sim_duration_s.
    Each balloon gets a unique cruise altitude within the scenario range for visual variety.
    """
    # Non-cruise flight time: warmup (45s) + ascent (~150s) + descent (~180s) ≈ 375s
    overhead_s = 375.0
    # Max available time for last balloon
    max_delay = sim_duration_s * 0.6  # Last wave starts at ~60% of total time

    rng = random.Random(42)  # deterministic for reproducibility
    profiles: list[dict[str, float]] = []

    for i in range(balloon_count):
        # Spread delays evenly with some jitter within each wave
        base_delay = (i / max(balloon_count - 1, 1)) * max_delay
        jitter = rng.uniform(-60.0, 60.0) if i > 0 else 0.0
        delay = max(0.0, base_delay + jitter)

        # Cruise duration: longest for early balloons, shorter for late ones
        max_cruise = sim_duration_s - delay - overhead_s
        # Target between 40% and 85% of max available cruise time
        cruise = rng.uniform(0.4, 0.85) * max_cruise
        cruise = max(600.0, min(cruise, 3600.0))  # clamp 10-60 min

        # Per-balloon propane burn multiplier: 0.7 to 1.3
        burn_mult = rng.uniform(0.7, 1.3)

        # Per-balloon cruise altitude: varies within scenario range for visual variety
        # Realistic hot air balloon altitudes: 150-600m typical, can reach 1500m+
        alt_min, alt_max = cruise_altitude_range
        cruise_alt = rng.uniform(alt_min, alt_max)

        profiles.append({
            "launch_delay_s": round(delay, 0),
            "cruise_duration_s": round(cruise, 0),
            "propane_burn_multiplier": round(burn_mult, 2),
            "cruise_altitude_m": round(cruise_alt, 0),
        })

    return profiles
