# Backend

FastAPI app, Python managed with uv. It serves the JSON API under `/api` and the static frontend at `/`.

## Layout

- `app/main.py` - `create_app()`, the app factory; turns `db.NotFound` and `db.Conflict` into 404 and 409
- `app/accounts.py` - routes for sign in, the user's own account, and user administration
- `app/boards.py` - routes for boards, sharing, activity and the AI chat
- `app/deps.py` - dependencies: the database path, the signed-in user, the administrator check
- `app/db.py` - SQLite access; every function opens its own connection. Also the schema, the upgrade from version 1 and the demo account
- `app/models.py` - Pydantic models, board validation, `describe_changes` (the activity log), conversion to and from the AI's board shape
- `app/security.py` - password hashing (scrypt, standard library)
- `app/templates.py` - the boards a new board can start from, including the welcome board
- `app/ai.py` - the OpenRouter call (model set by `MODEL`, Structured Outputs)
- `tests/` - pytest; `test_ai_live.py` calls OpenRouter and is skipped without a key

## Configuration (environment variables)

| Variable | Default | Purpose |
| --- | --- | --- |
| `DB_PATH` | `data/pm.db` | SQLite file, created on startup if missing |
| `STATIC_DIR` | `static` | Directory of the built frontend |
| `OPENROUTER_API_KEY` | none | Needed by the chat route only |
| `COOKIE_SECURE` | off | Set to `1` behind HTTPS to mark the session cookie `Secure` |

## API

All routes except health, login and register need the session cookie (401 without it).

| Method | Path | Notes |
| --- | --- | --- |
| GET | /api/health | `{"status": "ok"}` |
| POST | /api/register | Body `{username, password, displayName?}`; creates a member with a welcome board and signs in. 409 if the username is taken |
| POST | /api/login | Body `{username, password}`; 204 and a `session` cookie, or 401 |
| POST | /api/logout | 204 |
| GET | /api/me | `{username, displayName, role}` |
| PATCH | /api/me | Body `{displayName}` |
| PUT | /api/me/password | Body `{currentPassword, newPassword}`; closes the user's other sessions |
| DELETE | /api/me | Deletes the account and the boards it owns |
| GET | /api/users | Administrators only, like the two below |
| PATCH | /api/users/{username} | Body `{role?, password?}` |
| DELETE | /api/users/{username} | |
| GET | /api/templates | Starting points for a new board |
| GET | /api/boards | The boards the user owns or is a member of, with counts |
| POST | /api/boards | Body `{name, description?, template?}`; 201 with the board |
| GET | /api/boards/{id} | `{id, name, description, role, version, members, board}` |
| PUT | /api/boards/{id} | Body `{board, version}`; returns the new `{version}`. 422 if the board is inconsistent, 409 if `version` is stale |
| PATCH | /api/boards/{id} | Body `{name?, description?}`; owner only |
| DELETE | /api/boards/{id} | Owner only |
| POST | /api/boards/{id}/duplicate | Copies a visible board into a new one owned by the caller |
| PUT | /api/boards/{id}/members/{username} | Body `{role}` (`editor` or `viewer`); owner only |
| DELETE | /api/boards/{id}/members/{username} | The owner removes anyone; a member removes themselves |
| GET | /api/boards/{id}/activity | The latest 100 changes, newest first |
| POST | /api/boards/{id}/chat | Body `{messages: [{role, content}]}`; returns `{reply, board, version}` where `board` is null unless the AI changed it |

## Accounts and roles

- A user is an `admin` or a `member`. Administrators manage accounts; they do not see other people's boards. The last administrator cannot be demoted or deleted.
- A fresh database gets the demo administrator `user` / `password` (`DEMO_USERNAME`, `DEMO_PASSWORD` in `app/db.py`).
- Usernames are stored in lower case. Passwords are stored as `salt$hash` (scrypt).
- A session is a random token in the `sessions` table, set as an httpOnly cookie. Changing a password deletes the user's sessions.

## Boards and access

- On a board a user is `owner`, `editor` or `viewer` (`boards._open` checks the level a route needs). A board the user cannot see answers 404, an action above their role 403.
- A column marked `done` holds finished cards; progress counts those.
- Each save increments `boards.version`. A save must name the version it was edited from, so two people cannot silently overwrite each other.
- Every save is compared with the stored board and the differences are written to `activity` in plain words.

## AI chat

The chat route sends the system prompt with the date, the board members and the board, plus the conversation, and asks for an `AIResult` (`reply`, `board`) as a Structured Output. The AI sees the board with cards nested inside columns (`AIBoard`), without checklists and card limits. `from_ai_board` converts its answer back: known column and card ids are kept (with what the AI does not see), anything else gets a new id. An answer that is inconsistent, comes from a viewer, or arrives after someone else saved is not applied; the reply is still delivered, with a note.

See docs/DATABASE.md for the schema.

## Commands

Run from `backend/`:

- `uv run pytest` - tests
- `uv run --env-file ../.env pytest tests/test_ai_live.py` - live AI tests
- `uv run uvicorn app.main:create_app --factory --reload` - dev server (set `STATIC_DIR` to `../frontend/out` after `npm run build`)
