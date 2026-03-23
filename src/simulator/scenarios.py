"""Flight scenario presets — normal, strong_wind, emergency, plus Activator test scenarios."""

from __future__ import annotations

import random

from simulator.models import ScenarioConfig, WindLayer

# ---------------------------------------------------------------------------
# Normal scenario — calm conditions
# ---------------------------------------------------------------------------

_NORMAL_LAYERS = [
    WindLayer(altitude_min_m=0, altitude_max_m=200, base_speed_kmh=5.0, base_direction_deg=180.0, gust_intensity=0.1),
    WindLayer(altitude_min_m=200, altitude_max_m=500, base_speed_kmh=8.0, base_direction_deg=200.0, gust_intensity=0.1),
    WindLayer(altitude_min_m=500, altitude_max_m=1000, base_speed_kmh=12.0, base_direction_deg=220.0, gust_intensity=0.15),
    WindLayer(altitude_min_m=1000, altitude_max_m=2000, base_speed_kmh=18.0, base_direction_deg=240.0, gust_intensity=0.2),
]

NORMAL = ScenarioConfig(
    name="normal",
    wind_layers=_NORMAL_LAYERS,
    max_wind_speed_kmh=20.0,
    propane_burn_multiplier=1.0,
    emergency_propane_drop=False,
    cruise_altitude_range=(300.0, 600.0),
)

# ---------------------------------------------------------------------------
# Strong wind scenario — gusts exceeding 25 km/h
# ---------------------------------------------------------------------------

_STRONG_WIND_LAYERS = [
    WindLayer(altitude_min_m=0, altitude_max_m=200, base_speed_kmh=15.0, base_direction_deg=190.0, gust_intensity=0.4),
    WindLayer(altitude_min_m=200, altitude_max_m=500, base_speed_kmh=22.0, base_direction_deg=210.0, gust_intensity=0.5),
    WindLayer(altitude_min_m=500, altitude_max_m=1000, base_speed_kmh=30.0, base_direction_deg=250.0, gust_intensity=0.6),
    WindLayer(altitude_min_m=1000, altitude_max_m=2000, base_speed_kmh=40.0, base_direction_deg=270.0, gust_intensity=0.7),
]

STRONG_WIND = ScenarioConfig(
    name="strong_wind",
    wind_layers=_STRONG_WIND_LAYERS,
    max_wind_speed_kmh=50.0,
    propane_burn_multiplier=1.3,
    emergency_propane_drop=False,
    cruise_altitude_range=(200.0, 400.0),
)

# ---------------------------------------------------------------------------
# Emergency scenario — rapid propane loss
# ---------------------------------------------------------------------------

_EMERGENCY_LAYERS = [
    WindLayer(altitude_min_m=0, altitude_max_m=200, base_speed_kmh=8.0, base_direction_deg=180.0, gust_intensity=0.15),
    WindLayer(altitude_min_m=200, altitude_max_m=500, base_speed_kmh=12.0, base_direction_deg=200.0, gust_intensity=0.2),
    WindLayer(altitude_min_m=500, altitude_max_m=1000, base_speed_kmh=16.0, base_direction_deg=230.0, gust_intensity=0.25),
    WindLayer(altitude_min_m=1000, altitude_max_m=2000, base_speed_kmh=20.0, base_direction_deg=250.0, gust_intensity=0.3),
]

EMERGENCY = ScenarioConfig(
    name="emergency",
    wind_layers=_EMERGENCY_LAYERS,
    max_wind_speed_kmh=25.0,
    propane_burn_multiplier=2.5,
    emergency_propane_drop=True,
    cruise_altitude_range=(300.0, 500.0),
)

# ---------------------------------------------------------------------------
# Registry
# ---------------------------------------------------------------------------

_SCENARIOS: dict[str, ScenarioConfig] = {
    "normal": NORMAL,
    "strong_wind": STRONG_WIND,
    "emergency": EMERGENCY,
}


def get_scenario_config(name: str) -> ScenarioConfig:
    """Get a scenario config by name."""
    if name not in _SCENARIOS:
        raise ValueError(f"Unknown scenario: {name}. Available: {list(_SCENARIOS.keys())}")
    return _SCENARIOS[name]


def randomize_wind_layers(
    base_layers: list[WindLayer],
    seed: int,
    *,
    speed_jitter: float = 0.25,
    direction_jitter_deg: float = 20.0,
    gust_jitter: float = 0.15,
) -> list[WindLayer]:
    """Create per-balloon wind variation from a base scenario.

    Each balloon gets its own wind profile with ±speed_jitter (fraction),
    ±direction_jitter_deg, and ±gust_jitter applied to every layer.
    """
    rng = random.Random(seed)
    result: list[WindLayer] = []
    for layer in base_layers:
        speed_factor = 1.0 + rng.uniform(-speed_jitter, speed_jitter)
        dir_offset = rng.uniform(-direction_jitter_deg, direction_jitter_deg)
        gust_offset = rng.uniform(-gust_jitter, gust_jitter)

        new_speed = max(0.0, layer.base_speed_kmh * speed_factor)
        new_dir = (layer.base_direction_deg + dir_offset) % 360
        new_gust = max(0.0, min(1.0, layer.gust_intensity + gust_offset))

        result.append(WindLayer(
            altitude_min_m=layer.altitude_min_m,
            altitude_max_m=layer.altitude_max_m,
            base_speed_kmh=round(new_speed, 1),
            base_direction_deg=round(new_dir, 1),
            gust_intensity=round(new_gust, 2),
        ))
    return result
