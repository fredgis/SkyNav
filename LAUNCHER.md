# SkyNav Launcher

Start the SkyNav 3D Fleet Viewer with balloon telemetry simulation.

## Quick Start (recommended)

```powershell
cd SkyNav
.\go.ps1
```

This launches **20 balloons** with the browser and Event Hub telemetry enabled.  
Click **Start** in the browser to begin the simulation.

## Full Launcher

```powershell
.\launch.ps1 -FleetSize 20 -SkipInstall
```

### Parameters

| Parameter | Default | Description |
|-----------|---------|-------------|
| `-FleetSize N` | from fleet.yaml | Number of balloons to simulate |
| `-Scenario X` | normal | Scenario name |
| `-Port N` | 8080 | HTTP viewer port |
| `-NoBrowser` | off | Skip auto-open browser |
| `-SkipInstall` | off | Skip pip install (faster when deps are already installed) |

## Prerequisites

1. Python 3.11+ with a `.venv` virtual environment at the repo root
2. A `.env` file at the repo root (copy from `.env.template`):
   ```
   SKYNAV_EVENTHUB_CONNECTION_STRING=<your-connection-string>
   CESIUM_ION_TOKEN=<your-cesium-token>
   ```

> **Note:** The `.env` file contains secrets and must never be committed.

## Stopping

Press `Ctrl+C` in the terminal to stop the simulation.
