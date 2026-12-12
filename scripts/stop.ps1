# Stop the app (Windows). The board data is kept.
Set-Location (Join-Path $PSScriptRoot "..")
docker compose down
