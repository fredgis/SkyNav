"""Configuration loader using pydantic-settings and YAML fleet definitions."""

from __future__ import annotations

import os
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
    eventhub_namespace: str | None = None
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
        event_hub_namespace=settings.eventhub_namespace,
        event_hub_name=settings.eventhub_name,
    )


def create_publisher(config: FleetConfig) -> Publisher:
    """Factory: returns ConsolePublisher or EventHubPublisher based on config."""
    if config.event_hub_namespace:
        from simulator.eventhub_publisher import EventHubPublisher

        return EventHubPublisher(
            fully_qualified_namespace=config.event_hub_namespace,
            eventhub_name=config.event_hub_name or "",
        )
    if config.event_hub_connection_string:
        from simulator.eventhub_publisher import EventHubPublisher

        return EventHubPublisher(
            connection_string=config.event_hub_connection_string,
            eventhub_name=config.event_hub_name or "",
        )
    return ConsolePublisher()
