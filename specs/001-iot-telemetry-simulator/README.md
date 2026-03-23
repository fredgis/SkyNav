# 001 - IoT Telemetry Simulator

This README is the practical installation guide for feature `001-iot-telemetry-simulator`.

The simulator source code lives under `src\`:

- `src\pyproject.toml`
- `src\requirements.txt`
- `src\simulator\`
- `src\config\fleet.yaml`

## Prerequisites

- Python 3.11+
- PowerShell or another shell able to activate a virtual environment
- Optional: an Azure Event Hubs namespace if you want to publish telemetry instead of printing JSON to stdout

## Recommended installation

From the repository root:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -e ".\src[dev]"
```

If you prefer the lightweight dependency file instead of the editable install:

```powershell
python -m pip install -r .\src\requirements.txt
```

## Run the simulator locally

Console mode prints telemetry to stdout every 5 seconds:

```powershell
Set-Location .\src
python -m simulator.main
```

## Run with Azure Event Hubs

Set the Event Hub connection values, then start the simulator:

```powershell
$env:SKYNAV_EVENTHUB_CONNECTION_STRING = "<event-hub-connection-string>"
$env:SKYNAV_EVENTHUB_NAME = "balloon-telemetry"
Set-Location .\src
python -m simulator.main
```

Useful runtime options:

```powershell
$env:SKYNAV_SCENARIO = "strong_wind"
$env:SKYNAV_FLEET_SIZE = "5"
$env:SKYNAV_EMIT_INTERVAL = "5.0"
```

## Tests

From the repository root:

```powershell
.\.venv\Scripts\Activate.ps1
pytest .\src\simulator -v
```

## What to customize

- Edit `src\config\fleet.yaml` to change the fleet definition
- Use `SKYNAV_SCENARIO` to switch between normal and alert-oriented flight conditions
- Use Event Hubs mode when chaining feature 001 into feature 002

## Related documents

- `spec.md` for requirements
- `quickstart.md` for the original step-by-step walkthrough
- `tasks.md` for the implementation breakdown
