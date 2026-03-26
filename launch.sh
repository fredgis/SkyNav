#!/usr/bin/env bash
# SkyNav 3D Fleet Viewer — Launcher (Linux/macOS)
# Usage: ./launch.sh [--fleet-size N] [--scenario S] [--port P] [--no-browser] [--skip-install]
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
SRC_DIR="$ROOT/src"
VENV_DIR="$ROOT/.venv"
ENV_FILE="$ROOT/.env"

FLEET_SIZE=""
SCENARIO=""
PORT=""
NO_BROWSER=false
SKIP_INSTALL=false

# --- Parse args ---
while [[ $# -gt 0 ]]; do
    case $1 in
        --fleet-size)  FLEET_SIZE="$2"; shift 2 ;;
        --scenario)    SCENARIO="$2"; shift 2 ;;
        --port)        PORT="$2"; shift 2 ;;
        --no-browser)  NO_BROWSER=true; shift ;;
        --skip-install) SKIP_INSTALL=true; shift ;;
        -h|--help)
            echo "Usage: $0 [--fleet-size N] [--scenario S] [--port P] [--no-browser] [--skip-install]"
            exit 0 ;;
        *) echo "Unknown option: $1"; exit 1 ;;
    esac
done

# --- Banner ---
echo ""
echo "  ╔══════════════════════════════════════╗"
echo "  ║   🎈  SkyNav 3D Fleet Viewer  🎈    ║"
echo "  ╚══════════════════════════════════════╝"
echo ""

# --- Load .env ---
if [[ -f "$ENV_FILE" ]]; then
    echo "[ENV] Loading $ENV_FILE"
    set -a
    # shellcheck disable=SC1090
    source <(grep -v '^\s*#' "$ENV_FILE" | grep -v '^\s*$')
    set +a
else
    echo "[WARN] No .env file found — using defaults"
fi

# --- CLI overrides ---
[[ -n "$FLEET_SIZE" ]] && export SKYNAV_FLEET_SIZE="$FLEET_SIZE" && echo "[CFG] Fleet size: $FLEET_SIZE"
[[ -n "$SCENARIO" ]]   && export SKYNAV_SCENARIO="$SCENARIO"     && echo "[CFG] Scenario: $SCENARIO"
[[ -n "$PORT" ]]        && export SKYNAV_VIEWER_PORT="$PORT"      && echo "[CFG] Port: $PORT"

VIEWER_PORT="${SKYNAV_VIEWER_PORT:-8080}"

# --- Summary ---
echo ""
echo "  Configuration:"
echo "    Fleet size : ${SKYNAV_FLEET_SIZE:-from fleet.yaml}"
echo "    Scenario   : ${SKYNAV_SCENARIO:-normal}"
echo "    Port       : $VIEWER_PORT"
echo "    Event Hub  : $([ -n "${SKYNAV_EVENTHUB_CONNECTION_STRING:-}" ] && echo 'Configured ✓' || echo 'Not configured (console mode)')"
echo "    Cesium     : $([ -n "${CESIUM_ION_TOKEN:-}" ] && echo 'Token set ✓' || echo 'No token (basic terrain)')"
echo ""

# --- Virtual environment ---
if [[ "$SKIP_INSTALL" == false ]]; then
    if [[ ! -d "$VENV_DIR" ]]; then
        echo "[VENV] Creating virtual environment..."
        python3 -m venv "$VENV_DIR"
    fi

    # shellcheck disable=SC1091
    source "$VENV_DIR/bin/activate"

    echo "[PIP] Installing dependencies..."
    pip install --quiet --upgrade pip
    pip install --quiet -r "$SRC_DIR/requirements.txt"
    pip install --quiet aiohttp python-dotenv
    echo "[PIP] Dependencies OK ✓"
else
    [[ -f "$VENV_DIR/bin/activate" ]] && source "$VENV_DIR/bin/activate"
fi

# --- Launch ---
echo "[RUN] Starting SkyNav 3D Viewer on http://localhost:$VIEWER_PORT"
echo "      Press Ctrl+C to stop"
echo ""

if [[ "$NO_BROWSER" == false ]]; then
    (sleep 2 && {
        if command -v xdg-open &>/dev/null; then
            xdg-open "http://localhost:$VIEWER_PORT"
        elif command -v open &>/dev/null; then
            open "http://localhost:$VIEWER_PORT"
        fi
    }) &
fi

cd "$SRC_DIR"
python -m viewer.server
