"""GPS trajectory generation within the Loire Valley operational area."""

from __future__ import annotations

from simulator.models import (
    AMBOISE,
    CHENONCEAU,
    CHAUMONT,
    LOIRE_LAT_MAX,
    LOIRE_LAT_MIN,
    LOIRE_LON_MAX,
    LOIRE_LON_MIN,
)

# Pre-defined waypoints for each launch site (lat, lon)
_WAYPOINTS: dict[str, list[tuple[float, float]]] = {
    "Amboise": [
        (47.413, 0.985),   # Launch
        (47.400, 1.010),
        (47.385, 1.050),
        (47.370, 1.080),
        (47.355, 1.100),
        (47.340, 1.120),
        (47.330, 1.150),
    ],
    "Chenonceau": [
        (47.325, 1.070),   # Launch
        (47.340, 1.050),
        (47.355, 1.030),
        (47.370, 1.010),
        (47.385, 0.990),
        (47.400, 0.970),
        (47.410, 0.950),
    ],
    "Chaumont-sur-Loire": [
        (47.479, 1.182),   # Launch
        (47.465, 1.160),
        (47.450, 1.140),
        (47.435, 1.120),
        (47.420, 1.100),
        (47.405, 1.080),
        (47.390, 1.060),
    ],
}


def get_waypoints(launch_site: str) -> list[tuple[float, float]]:
    """Return the waypoint list for a given launch site."""
    if launch_site not in _WAYPOINTS:
        raise ValueError(f"Unknown launch site: {launch_site}")
    return list(_WAYPOINTS[launch_site])


def interpolate_position(
    waypoints: list[tuple[float, float]],
    progress: float,
    drift_lat: float = 0.0,
    drift_lon: float = 0.0,
) -> tuple[float, float]:
    """Interpolate GPS position along waypoints.

    Args:
        waypoints: List of (lat, lon) waypoints.
        progress: Flight progress from 0.0 (start) to 1.0 (end).
        drift_lat: Wind-induced latitude drift to apply.
        drift_lon: Wind-induced longitude drift to apply.

    Returns:
        (latitude, longitude) clamped to Loire Valley bounds.
    """
    progress = max(0.0, min(1.0, progress))
    n = len(waypoints) - 1

    if n <= 0:
        lat, lon = waypoints[0]
    else:
        # Find segment
        segment_progress = progress * n
        idx = min(int(segment_progress), n - 1)
        t = segment_progress - idx

        lat1, lon1 = waypoints[idx]
        lat2, lon2 = waypoints[idx + 1]

        lat = lat1 + (lat2 - lat1) * t
        lon = lon1 + (lon2 - lon1) * t

    # Apply wind drift
    lat += drift_lat
    lon += drift_lon

    # Clamp to Loire Valley bounds
    lat = max(LOIRE_LAT_MIN, min(LOIRE_LAT_MAX, lat))
    lon = max(LOIRE_LON_MIN, min(LOIRE_LON_MAX, lon))

    return (lat, lon)
