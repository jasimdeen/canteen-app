#!/usr/bin/env bash
# Anna Adarsh College for Women - College Canteen start script for macOS / Linux
set -euo pipefail
cd "$(dirname "$0")"

HOST="${HOST:-127.0.0.1}"
PORT="${PORT:-5000}"
BROWSE_HOST="$HOST"
if [ "$BROWSE_HOST" = "0.0.0.0" ] || [ "$BROWSE_HOST" = "::" ]; then
  BROWSE_HOST="127.0.0.1"
fi

open_browser() {
  local url="$1"
  if command -v open >/dev/null 2>&1; then
    open "$url" >/dev/null 2>&1 || true
  elif command -v xdg-open >/dev/null 2>&1; then
    xdg-open "$url" >/dev/null 2>&1 || true
  fi
}

# Check if already running on default port
if curl -fsS "http://${BROWSE_HOST}:${PORT}/login" 2>/dev/null | grep -qi "adarsh"; then
  URL="http://${BROWSE_HOST}:${PORT}"
  echo "Anna Adarsh College for Women - College Canteen is already running at $URL"
  open_browser "$URL"
  exit 0
fi

# Find Python 3.9+
find_python() {
  for cmd in python3 python; do
    if command -v "$cmd" >/dev/null 2>&1; then
      if "$cmd" -c 'import sys; sys.exit(0 if sys.version_info >= (3, 9) else 1)' 2>/dev/null; then
        command -v "$cmd"
        return 0
      fi
    fi
  done
  return 1
}

# Ensure working virtual environment
if [ ! -x "./venv/bin/python" ] || ! ./venv/bin/python -c 'import sys; sys.exit(0 if sys.version_info >= (3, 9) else 1)' 2>/dev/null; then
  PY="$(find_python || true)"
  if [ -z "$PY" ]; then
    echo "Error: Python 3.9 or newer is required. Please install it and try again." >&2
    exit 1
  fi
  echo "Creating virtual environment using $PY..."
  rm -rf venv
  "$PY" -m venv venv
fi

# Ensure pip exists and all requirements are installed
if ! ./venv/bin/python -c '
import importlib.metadata as md, pathlib, sys
reqs = [l.split("#", 1)[0].strip() for l in pathlib.Path("requirements.txt").read_text().splitlines()]
reqs = [l for l in reqs if l and not l.startswith("-")]
from pip._vendor.packaging.requirements import Requirement
for raw in reqs:
    req = Requirement(raw)
    ver = md.version(req.name)
    if req.specifier and not req.specifier.contains(ver, prereleases=True):
        sys.exit(1)
' 2>/dev/null; then
  echo "Installing requirements..."
  ./venv/bin/python -m pip --version >/dev/null 2>&1 || ./venv/bin/python -m ensurepip --upgrade
  ./venv/bin/python -m pip install --disable-pip-version-check -r requirements.txt
fi

URL="http://${BROWSE_HOST}:${PORT}"
echo "Starting Anna Adarsh College for Women - College Canteen at $URL ..."

# Open browser once server responds
(
  for _ in $(seq 1 60); do
    if curl -fsS "${URL}/login" >/dev/null 2>&1; then
      open_browser "$URL"
      break
    fi
    sleep 0.25
  done
) &

HOST="$HOST" PORT="$PORT" exec ./venv/bin/python app.py
