# Quickstart: IoT Telemetry Simulator

**Feature**: 001-iot-telemetry-simulator

## Prerequisites

- Python 3.11+
- pip (or uv)

## Setup

```bash
# Clone and navigate to the project
cd SkyNav

# Create virtual environment
python -m venv .venv
source .venv/bin/activate  # Linux/macOS
# .venv\Scripts\Activate.ps1  # Windows PowerShell

# Install dependencies
pip install -r src/requirements.txt
```

## Console Mode (No Azure Credentials)

Run the simulator with default settings — 3 balloons, normal scenario, output to stdout:

```bash
python -m simulator.main
```

Telemetry JSON records print to stdout every 5 seconds:

```json
{"balloon_id": "B-001", "timestamp": "2026-03-05T08:30:15.000Z", "latitude": 47.413, ...}
{"balloon_id": "B-002", "timestamp": "2026-03-05T08:30:15.000Z", "latitude": 47.325, ...}
{"balloon_id": "B-003", "timestamp": "2026-03-05T08:30:15.000Z", "latitude": 47.479, ...}
```

## Event Hubs Mode

Set the connection string and run:

```bash
export SKYNAV_EVENTHUB_CONNECTION_STRING="Endpoint=sb://..."
export SKYNAV_EVENTHUB_NAME="balloon-telemetry"
python -m simulator.main
```

## Scenarios

```bash
# Normal flight (default)
SKYNAV_SCENARIO=normal python -m simulator.main

# Strong wind conditions
SKYNAV_SCENARIO=strong_wind python -m simulator.main

# Emergency landing scenario
SKYNAV_SCENARIO=emergency python -m simulator.main
```

## Fleet Configuration

Edit `config/fleet.yaml` to customize balloons, or override fleet size:

```bash
SKYNAV_FLEET_SIZE=5 python -m simulator.main
```

## Running Tests

```bash
# Run all tests
pytest src/simulator/

# Run with verbose output
pytest src/simulator/ -v

# Run property-based tests only
pytest src/simulator/ -k "hypothesis"
```

## Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `SKYNAV_EVENTHUB_CONNECTION_STRING` | No | None | Event Hub connection string (console mode if unset) |
| `SKYNAV_EVENTHUB_NAME` | No | None | Event Hub entity name |
| `SKYNAV_SCENARIO` | No | `normal` | Flight scenario: normal, strong_wind, emergency |
| `SKYNAV_FLEET_SIZE` | No | `3` | Number of balloons (overrides fleet.yaml) |
| `SKYNAV_EMIT_INTERVAL` | No | `5.0` | Telemetry emission interval in seconds |
