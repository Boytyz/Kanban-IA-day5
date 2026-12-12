# Scripts

Start and stop the app in Docker. Docker Desktop (or the Docker engine) must be running.

| | Start | Stop |
| --- | --- | --- |
| Mac, Linux | `./scripts/start.sh` | `./scripts/stop.sh` |
| Windows (PowerShell) | `.\scripts\start.ps1` | `.\scripts\stop.ps1` |

Start builds the image and runs `docker compose up` in the background; the app is then at http://localhost:8000. Stop runs `docker compose down`.

The scripts can be run from any directory. The database lives in the `pm-data` Docker volume, so stopping and starting keeps the board. To erase it: `docker compose down --volumes`.
