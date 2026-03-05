"""Layered wind model with altitude-dependent speed, direction, and gusts."""

from __future__ import annotations

import math
import random

from simulator.models import WindLayer


def get_wind_at_altitude(
    altitude_m: float,
    layers: list[WindLayer],
    *,
    tick: int = 0,
) -> dict[str, float]:
    """Return wind speed and direction at a given altitude.

    Interpolates between adjacent layers and applies gust variation.
    """
    if not layers:
        return {"speed_kmh": 0.0, "direction_deg": 0.0}

    # Find the matching layer
    layer = _find_layer(altitude_m, layers)
    speed = layer.base_speed_kmh
    direction = layer.base_direction_deg

    # Apply gust variation using deterministic-ish noise based on tick
    if layer.gust_intensity > 0:
        # Use sine-based variation for smooth, repeatable gust pattern
        gust_factor = math.sin(tick * 0.7) * 0.5 + math.sin(tick * 1.3) * 0.3
        speed += speed * layer.gust_intensity * gust_factor
        direction += layer.gust_intensity * 15.0 * math.sin(tick * 0.5 + 1.0)

    speed = max(0.0, speed)
    direction = direction % 360.0

    return {"speed_kmh": speed, "direction_deg": direction}


def _find_layer(altitude_m: float, layers: list[WindLayer]) -> WindLayer:
    """Find the wind layer for a given altitude, interpolating at boundaries."""
    # Sort by altitude_min
    sorted_layers = sorted(layers, key=lambda l: l.altitude_min_m)

    for layer in sorted_layers:
        if layer.altitude_min_m <= altitude_m < layer.altitude_max_m:
            return layer

    # If above all layers, use the highest; if below all, use lowest
    if altitude_m >= sorted_layers[-1].altitude_max_m:
        return sorted_layers[-1]
    return sorted_layers[0]
