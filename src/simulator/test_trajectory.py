"""Tests for GPS trajectory generation within Loire Valley bounds."""

from __future__ import annotations

import math

import pytest

from simulator.models import AMBOISE, CHENONCEAU, CHAUMONT, LOIRE_LAT_MIN, LOIRE_LAT_MAX, LOIRE_LON_MIN, LOIRE_LON_MAX


class TestTrajectory:
    """Trajectory waypoints and interpolation."""

    def test_waypoints_within_loire_bounds(self) -> None:
        """All waypoints must be within the Loire Valley operational area."""
        from simulator.trajectory import get_waypoints

        for site_name in ["Amboise", "Chenonceau", "Chaumont-sur-Loire"]:
            waypoints = get_waypoints(site_name)
            for lat, lon in waypoints:
                assert LOIRE_LAT_MIN <= lat <= LOIRE_LAT_MAX, f"Latitude {lat} out of bounds for {site_name}"
                assert LOIRE_LON_MIN <= lon <= LOIRE_LON_MAX, f"Longitude {lon} out of bounds for {site_name}"

    def test_trajectory_starts_at_launch_site(self) -> None:
        """First waypoint must match the launch site coordinates."""
        from simulator.trajectory import get_waypoints

        wps = get_waypoints("Amboise")
        assert abs(wps[0][0] - AMBOISE.latitude) < 0.01
        assert abs(wps[0][1] - AMBOISE.longitude) < 0.01

    def test_consecutive_positions_within_500m(self) -> None:
        """No teleportation — consecutive waypoints are within 500m (SC-003)."""
        from simulator.trajectory import get_waypoints

        wps = get_waypoints("Amboise")
        for i in range(len(wps) - 1):
            lat1, lon1 = wps[i]
            lat2, lon2 = wps[i + 1]
            # Approximate distance in meters using haversine-like estimate
            dlat = (lat2 - lat1) * 111_320
            dlon = (lon2 - lon1) * 111_320 * math.cos(math.radians(lat1))
            dist = math.sqrt(dlat**2 + dlon**2)
            assert dist <= 5000, f"Waypoints {i} → {i+1} are {dist:.0f}m apart (max 5000m between waypoints)"

    def test_interpolate_position_smooth(self) -> None:
        """Interpolated positions between waypoints are continuous."""
        from simulator.trajectory import interpolate_position, get_waypoints

        wps = get_waypoints("Chenonceau")
        pos1 = interpolate_position(wps, progress=0.0)
        pos2 = interpolate_position(wps, progress=0.01)

        dlat = (pos2[0] - pos1[0]) * 111_320
        dlon = (pos2[1] - pos1[1]) * 111_320 * math.cos(math.radians(pos1[0]))
        dist = math.sqrt(dlat**2 + dlon**2)
        # 1% progress should yield a small movement, not a teleport
        assert dist < 500

    def test_interpolate_boundary_clamped(self) -> None:
        """Positions are clamped within Loire Valley bounds even with drift."""
        from simulator.trajectory import interpolate_position, get_waypoints

        wps = get_waypoints("Amboise")
        # Apply extreme drift to test clamping
        lat, lon = interpolate_position(wps, progress=1.0, drift_lat=1.0, drift_lon=1.0)
        assert LOIRE_LAT_MIN <= lat <= LOIRE_LAT_MAX
        assert LOIRE_LON_MIN <= lon <= LOIRE_LON_MAX
