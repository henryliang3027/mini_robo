#!/bin/bash
set -e

echo "========================================="
echo "  YOLO Annotation Platform"
echo "========================================="

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Start backend
echo ""
echo "[1/3] Setting up backend virtualenv & dependencies..."
cd "$SCRIPT_DIR/backend"

# Create virtualenv if it doesn't exist
if [ ! -d "venv" ]; then
  python3 -m venv venv
fi

# Activate virtualenv
source venv/bin/activate

pip install -r requirements.txt -q

echo "[2/3] Starting backend on http://localhost:8000 ..."
uvicorn main:app --host 0.0.0.0 --port 8000 --reload &
BACKEND_PID=$!

# Start frontend
echo "[3/3] Installing frontend dependencies..."
cd "$SCRIPT_DIR/frontend"
npm install --legacy-peer-deps --silent

echo ""
echo "Starting frontend on http://localhost:3000 ..."
npm run dev &
FRONTEND_PID=$!

echo ""
echo "========================================="
echo "  Backend  -> http://localhost:8000"
echo "  Frontend -> http://localhost:3000"
echo "  API Docs -> http://localhost:8000/docs"
echo "========================================="
echo ""
echo "Press Ctrl+C to stop both servers"

cleanup() {
  echo ""
  echo "Stopping servers..."
  kill $BACKEND_PID 2>/dev/null || true
  kill $FRONTEND_PID 2>/dev/null || true
  echo "Done."
}

trap cleanup EXIT INT TERM
wait
