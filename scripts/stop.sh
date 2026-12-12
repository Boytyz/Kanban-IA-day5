#!/bin/sh
# Stop the app (Mac and Linux). The board data is kept.
set -e
cd "$(dirname "$0")/.."
docker compose down
