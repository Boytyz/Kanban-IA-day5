# Backend

FastAPI app, Python managed with uv. It serves the JSON API under `/api` and the static frontend at `/`.

## Layout

- `app/main.py` - routes and `create_app()`, the app factory
- `app/db.py` - SQLite access; every function opens its own connection
- `app/models.py` - Pydantic models, board validation, conversion to and from the AI's board shape
- `app/ai.py` - the OpenRouter call (model set by `MODEL`, Structured Outputs)
- `app/default_board.py` - the board a new user starts with
- `tests/` - pytest; `test_ai_live.py` calls OpenRouter and is skipped without a key

## Configuration (environment variables)

| Variable | Default | Purpose |
| --- | --- | --- |
| `DB_PATH` | `data/pm.db` | SQLite file, created on startup if missing |
| `STATIC_DIR` | `static` | Directory of the built frontend |
| `OPENROUTER_API_KEY` | none | Needed by `/api/chat` only |

## API

| Method | Path | Notes |
| --- | --- | --- |
| GET | /api/health | `{"status": "ok"}` |
| POST | /api/login | Body `{username, password}`; 204 and a `session` cookie, or 401 |
| POST | /api/logout | 204 |
| GET | /api/me | `{username}`, or 401 |
| GET | /api/board | The user's board |
| PUT | /api/board | Replaces the board; 422 if a card is not in exactly one column |
| POST | /api/chat | Body `{messages: [{role, content}]}`; returns `{reply, board}` where `board` is null unless the AI changed it |

All routes except health and login need the session cookie.

## Sign in

The only valid credentials are hardcoded in `app/main.py` (`user` / `password`). On sign in the user row and their default board are created if missing, and a random session token is stored in the `sessions` table and set as an httpOnly cookie.

## AI chat

`/api/chat` sends the system prompt with the board, plus the conversation, and asks for an `AIResult` (`reply`, `board`) as a Structured Output. The AI sees the board with cards nested inside columns (`AIBoard`). `from_ai_board` converts its answer back: columns must be unchanged apart from titles, existing card ids are kept, and any other card gets a new id. An answer that breaks these rules is not saved.

See docs/DATABASE.md for the schema.

## Commands

Run from `backend/`:

- `uv run pytest` - tests
- `uv run --env-file ../.env pytest tests/test_ai_live.py` - live AI tests
- `uv run uvicorn app.main:create_app --factory --reload` - dev server (set `STATIC_DIR` to `../frontend/out` after `npm run build`)
