# Implementation Plan: IoT Telemetry Simulator

**Branch**: `001-iot-telemetry-simulator` | **Date**: 2026-03-05 | **Spec**: [spec.md](spec.md)
**Input**: Feature specification from `/specs/001-iot-telemetry-simulator/spec.md`

## Summary

Build a Python asyncio-based IoT simulator that generates realistic hot air balloon telemetry for a configurable fleet flying over the Loire Valley. Telemetry records (GPS, altitude, wind, propane, flight phase) are emitted every 5 seconds per balloon and streamed as JSON to Azure Event Hubs via async batched sending, with a console fallback for local development. Pydantic v2 models enforce the data contract aligned with the downstream Eventhouse `balloon_telemetry` table schema.

## Technical Context

**Language/Version**: Python 3.11+
**Primary Dependencies**: Pydantic v2, pydantic-settings, azure-eventhub (async), PyYAML
**Storage**: N/A — all state in-memory during simulation
**Testing**: pytest + hypothesis (property-based testing)
**Target Platform**: Linux/macOS/Windows (CLI process, no GUI)
**Project Type**: CLI application (long-running async process)
**Performance Goals**: Sustain 5-second emission interval for up to 20 concurrent balloons with < 500ms jitter per cycle
**Constraints**: < 200MB memory, no external database, graceful degradation on Event Hub failure
**Scale/Scope**: 1–20 balloons per simulation run, single-process

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| # | Principle | Status | Evidence |
|---|-----------|--------|----------|
| I | Spec-Driven TDD | ✅ PASS | Plan references spec.md written before implementation; tasks will enforce red-green-refactor cycle |
| II | No Hardcoded Secrets | ✅ PASS | Event Hub connection string via `SKYNAV_EVENTHUB_CONNECTION_STRING` env var; pydantic-settings `SecretStr`; `.env` in `.gitignore` |
| III | Data Contract Alignment | ✅ PASS | Pydantic `TelemetryPayload` fields match Eventhouse `balloon_telemetry` columns exactly (FR-010); contract documented in `contracts/` |
| IV | Co-located Tests | ✅ PASS | Test files live adjacent to source in `src/simulator/` (e.g., `models.py` → `test_models.py`) |
| V | Strict Typing | ✅ PASS | Python type hints with PEP 604 unions; Pydantic v2 strict validation; mypy-compatible |
| VI | Realistic Simulation | ✅ PASS | Loire Valley coordinates (47.0–47.5°N, 0.5–1.5°E); layered wind model; propane physics; 5s emission interval |
| VII | Async-First | ✅ PASS | `asyncio.run()` entry point; `azure.eventhub.aio.EventHubProducerClient`; all I/O is async |

**Gate Result**: ALL PRINCIPLES PASS — proceed to Phase 0.

## Project Structure

### Documentation (this feature)

```text
specs/001-iot-telemetry-simulator/
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
├── contracts/           # Phase 1 output
│   └── telemetry-payload.md
└── tasks.md             # Phase 2 output (created by /speckit.tasks)
```

### Source Code (repository root)

```text
src/
├── simulator/
│   ├── __init__.py           # Package init, version
│   ├── main.py               # Entry point: asyncio.run(), CLI arg parsing
│   ├── config.py             # YAML loading + Pydantic BaseSettings (SKYNAV_* env vars)
│   ├── models.py             # TelemetryPayload, BalloonConfig, FlightState, WindLayer
│   ├── balloon.py            # Balloon simulation engine (state machine, physics)
│   ├── wind.py               # Layered wind model (altitude bands, gusts, drift)
│   ├── trajectory.py         # GPS waypoint interpolation (Loire Valley paths)
│   ├── publisher.py          # Abstract publisher + EventHubPublisher + ConsolePublisher
│   ├── scenarios.py          # Flight scenario presets (normal, strong_wind, emergency)
│   ├── test_models.py        # Co-located tests for models
│   ├── test_balloon.py       # Co-located tests for balloon engine
│   ├── test_wind.py          # Co-located tests for wind model
│   ├── test_trajectory.py    # Co-located tests for trajectory
│   ├── test_publisher.py     # Co-located tests for publisher
│   └── conftest.py           # Shared pytest fixtures
├── config/
│   └── fleet.yaml            # Default fleet configuration
├── requirements.txt
└── pyproject.toml
```

**Structure Decision**: Single-project layout with co-located tests (Constitution Principle IV). Tests live alongside source files in `src/simulator/` rather than a separate `tests/` directory. Configuration files are in `config/` at the project root.

## Complexity Tracking

No violations detected — no entries required.
