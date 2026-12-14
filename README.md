# Kanban Studio

A project management app built on Kanban boards: accounts, several boards per user, sharing, and an AI assistant. Next.js frontend, FastAPI backend, SQLite, one Docker container.

## Run

Docker must be running.

- Mac, Linux: `./scripts/start.sh`, then `./scripts/stop.sh`
- Windows: `.\scripts\start.ps1`, then `.\scripts\stop.ps1`

Open http://localhost:8000. Sign in with `user` / `password` (an administrator; change the password in "Your account"), or create your own account.

The AI assistant needs an OpenRouter key in a `.env` file at the project root:

```
OPENROUTER_API_KEY=sk-or-v1-...
```

## Test

- Backend: `cd backend && uv run pytest`
- Frontend unit tests: `cd frontend && npm run test:unit`
- End to end: `cd frontend && npm run test:e2e` (needs `uv`)

See AGENTS.md, docs/PLAN.md and docs/DATABASE.md for details.
