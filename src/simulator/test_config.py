"""Tests for config loading, fleet validation, and scenario selection."""

from __future__ import annotations

import os

import pytest

from simulator.config import load_config, load_fleet_yaml, SimulatorSettings
from simulator.models import BalloonConfig
from simulator.scenarios import get_scenario_config


class TestFleetYamlLoading:
    def test_loads_3_balloons_from_default_yaml(self) -> None:
        balloons = load_fleet_yaml()
        assert len(balloons) == 3

    def test_each_balloon_has_unique_id(self) -> None:
        balloons = load_fleet_yaml()
        ids = [b.balloon_id for b in balloons]
        assert len(ids) == len(set(ids))

    def test_each_balloon_has_valid_launch_site(self) -> None:
        balloons = load_fleet_yaml()
        valid_sites = {"Amboise", "Chenonceau", "Chaumont-sur-Loire"}
        for b in balloons:
            assert b.launch_site in valid_sites


class TestFleetSizeOverride:
    def test_fleet_size_1(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setenv("SKYNAV_FLEET_SIZE", "1")
        config = load_config()
        assert len(config.balloons) == 1

    def test_fleet_size_5_generates_extras(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setenv("SKYNAV_FLEET_SIZE", "5")
        config = load_config()
        assert len(config.balloons) == 5
        ids = [b.balloon_id for b in config.balloons]
        assert len(ids) == len(set(ids))

    def test_fleet_size_zero_rejected(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setenv("SKYNAV_FLEET_SIZE", "0")
        with pytest.raises(ValueError, match="SKYNAV_FLEET_SIZE must be >= 1"):
            load_config()

    def test_fleet_size_negative_rejected(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setenv("SKYNAV_FLEET_SIZE", "-1")
        with pytest.raises(ValueError, match="SKYNAV_FLEET_SIZE must be >= 1"):
            load_config()


class TestScenarioSelection:
    def test_normal_scenario(self) -> None:
        sc = get_scenario_config("normal")
        assert sc.name == "normal"
        assert sc.max_wind_speed_kmh <= 20.0
        assert sc.propane_burn_multiplier == 1.0

    def test_strong_wind_scenario(self) -> None:
        sc = get_scenario_config("strong_wind")
        assert sc.name == "strong_wind"
        assert sc.max_wind_speed_kmh > 25.0
        assert sc.propane_burn_multiplier > 1.0

    def test_emergency_scenario(self) -> None:
        sc = get_scenario_config("emergency")
        assert sc.name == "emergency"
        assert sc.emergency_propane_drop is True
        assert sc.propane_burn_multiplier > 2.0

    def test_unknown_scenario_rejected(self) -> None:
        with pytest.raises(ValueError, match="Unknown scenario"):
            get_scenario_config("nonexistent")

    def test_scenario_from_env_var(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setenv("SKYNAV_SCENARIO", "strong_wind")
        config = load_config()
        assert config.scenario == "strong_wind"
