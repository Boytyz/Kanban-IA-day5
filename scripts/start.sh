#!/bin/sh
# Build and start the app (Mac and Linux).
set -e
cd "$(dirname "$0")/.."
docker compose up --build --detach
echo "The app is running at http://localhost:8000"
