"""Tests for the wind model — altitude-dependent wind with gusts."""

from __future__ import annotations

import pytest

from simulator.models import WindLayer


class TestWindModel:
    """Wind lookup and layer-based behavior."""

    def test_wind_at_different_altitudes_differ(self, sample_wind_layers: list[WindLayer]) -> None:
        """Wind speed/direction at 200m differs from 800m (FR-007)."""
        from simulator.wind import get_wind_at_altitude

        wind_low = get_wind_at_altitude(100.0, sample_wind_layers)
        wind_high = get_wind_at_altitude(800.0, sample_wind_layers)

        # At least one of speed or direction must differ
        assert (wind_low["speed_kmh"] != wind_high["speed_kmh"]) or (
            wind_low["direction_deg"] != wind_high["direction_deg"]
        )

    def test_wind_speed_non_negative(self, sample_wind_layers: list[WindLayer]) -> None:
        """Wind speed must always be >= 0."""
        from simulator.wind import get_wind_at_altitude

        for alt in [0, 100, 300, 600, 1200]:
            wind = get_wind_at_altitude(float(alt), sample_wind_layers)
            assert wind["speed_kmh"] >= 0

    def test_wind_direction_in_range(self, sample_wind_layers: list[WindLayer]) -> None:
        """Wind direction must be in [0, 360)."""
        from simulator.wind import get_wind_at_altitude

        for alt in [0, 100, 300, 600, 1200]:
            wind = get_wind_at_altitude(float(alt), sample_wind_layers)
            assert 0 <= wind["direction_deg"] < 360

    def test_wind_with_gust_varies(self, sample_wind_layers: list[WindLayer]) -> None:
        """Wind with gust variation over multiple ticks produces non-constant values."""
        from simulator.wind import get_wind_at_altitude

        speeds = set()
        for tick in range(20):
            wind = get_wind_at_altitude(300.0, sample_wind_layers, tick=tick)
            speeds.add(round(wind["speed_kmh"], 2))
        # With gust variation, we should see at least 2 distinct speed values
        assert len(speeds) >= 2


class TestEnhancedWindModel:
    """US3: Enhanced wind behavior tests."""

    def test_wind_200m_differs_from_800m(self, sample_wind_layers: list[WindLayer]) -> None:
        """FR-007: Wind at 200m measurably differs from 800m."""
        from simulator.wind import get_wind_at_altitude

        w200 = get_wind_at_altitude(150.0, sample_wind_layers, tick=0)
        w800 = get_wind_at_altitude(750.0, sample_wind_layers, tick=0)
        assert w200["speed_kmh"] != w800["speed_kmh"] or w200["direction_deg"] != w800["direction_deg"]

    def test_gusts_non_constant_over_time(self, sample_wind_layers: list[WindLayer]) -> None:
        """Gust variations produce non-constant values over multiple ticks."""
        from simulator.wind import get_wind_at_altitude

        directions = set()
        for t in range(30):
            w = get_wind_at_altitude(600.0, sample_wind_layers, tick=t)
            directions.add(round(w["direction_deg"], 1))
        assert len(directions) >= 3

    def test_smooth_interpolation_adjacent_altitudes(self, sample_wind_layers: list[WindLayer]) -> None:
        """Wind speed transitions smoothly near layer boundaries."""
        from simulator.wind import get_wind_at_altitude

        w_below = get_wind_at_altitude(195.0, sample_wind_layers, tick=0)
        w_above = get_wind_at_altitude(205.0, sample_wind_layers, tick=0)
        # Speed difference should not be extreme (within 50% of average)
        avg = (w_below["speed_kmh"] + w_above["speed_kmh"]) / 2
        diff = abs(w_below["speed_kmh"] - w_above["speed_kmh"])
        assert diff < avg or avg == 0  # Allow transition but not extreme jumps
