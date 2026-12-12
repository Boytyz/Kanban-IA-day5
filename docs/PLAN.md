# Project plan

Each part lists its substeps as a checklist, the tests to write, and the success criteria. A part is done when every box is ticked and its success criteria are met.

## Status

Parts 1 to 10 are built and verified (2026-12-12):

- Tests: 35 backend tests (3 of them call OpenRouter for real), 26 frontend unit tests, 14 end to end tests.
- Docker: the start script builds and runs the container; sign in, the board, and persistence of the board and session across stop and start were checked against it.
- AI: in the app running in Docker, the assistant added a card, then moved and renamed it, and the board on screen followed.

Still open: user approval of this plan (Part 1).

Model: the app uses `nvidia/nemotron-3.5-super-vl:free` instead of the course's `openai/gpt-oss-120b`, because the OpenRouter account has no credits and gpt-oss-120b has no free variant (OpenRouter answered 402 "Insufficient credits"). gpt-oss-120b is listed by OpenRouter as supporting Structured Outputs but has not been tried here. To switch back, change `MODEL` in backend/app/ai.py. Free models are rate limited by OpenRouter.

## Decisions agreed with the user

- Card editing (title and details) is added to the frontend in Part 3; the starting demo only supports add, delete and move.
- The board is stored as one JSON document per user in SQLite (tables `users`, `boards`, `sessions`). See docs/DATABASE.md.
- Sign in is checked by the backend (`POST /api/login`), which sets a session cookie. The credentials stay hardcoded to `user` / `password`.
- The frontend is a Next.js static export (`output: "export"`) served by FastAPI.
- Chat history lives in frontend memory only; it is not persisted.
- The AI returns the full updated board; the backend validates it and saves it.
- No git commits unless the user asks.
- Docs stay in English.

## Architecture

```
Browser --> FastAPI (port 8000)
              /api/*   JSON API (auth, board, chat)
              /        static Next.js export
              SQLite file in a Docker volume
              OpenRouter for chat (model: see Status)
```

API:

| Method | Path | Purpose |
| --- | --- | --- |
| GET | /api/health | Liveness check |
| POST | /api/login | Check credentials, set session cookie |
| POST | /api/logout | Clear session |
| GET | /api/me | Current user, 401 if signed out |
| GET | /api/board | The signed-in user's board |
| PUT | /api/board | Replace the signed-in user's board |
| POST | /api/chat | Send chat history to the AI, get a reply and an optional board update |

Local runs without Docker: `uv run` for the backend and `npm` for the frontend. Playwright starts the backend itself, serving the built frontend, on port 8010 with a throwaway database.

## Part 1: Plan

- [x] Review AGENTS.md, this plan and the existing frontend
- [x] Agree open questions with the user
- [x] Enrich this document with substeps, tests and success criteria
- [x] Create frontend/AGENTS.md describing the existing code
- [ ] User checks and approves the plan

Success: the user has approved this document.

## Part 2: Scaffolding

- [x] backend/ FastAPI project managed with uv (`pyproject.toml`, `uv.lock`)
- [x] `GET /api/health` returns `{"status": "ok"}`
- [x] Backend serves static files from a configurable directory at `/`
- [x] Dockerfile (multi-stage: build frontend with Node, run backend with uv) and compose.yaml
- [x] scripts/: start and stop scripts for Mac/Linux (`.sh`) and Windows (`.ps1`)
- [x] Update backend/AGENTS.md and scripts/AGENTS.md
- [x] Verify in Docker: start script brings the app up, the page loads and the API call succeeds

Tests: backend unit test for `/api/health`; backend test that a file in the static directory is served at `/`.

Success: after the start script, http://localhost:8000 shows a page and `/api/health` answers; the stop script stops the container.

Note: the hello world page of this part was replaced directly by the real frontend of Part 3, so static serving is proven by the frontend itself.

## Part 3: Add in Frontend

- [x] Configure Next.js static export
- [x] Backend serves the exported frontend at `/` (the Dockerfile copies it in)
- [x] Add card editing (title and details) to the board
- [x] Unit tests for board logic and components, including editing
- [x] End to end tests run against the backend serving the built frontend

Tests: Vitest component tests (render, rename column, add, edit, delete card), `moveCard` unit tests, Playwright (board loads, add card, edit card, move card).

Success: the Kanban demo is displayed at `/` when served by the backend; all tests pass.

## Part 4: Fake user sign in

- [x] `POST /api/login`, `POST /api/logout`, `GET /api/me` with an httpOnly session cookie
- [x] Sessions stored in SQLite so a restart does not sign the user out
- [x] Login screen shown at `/` when signed out; wrong credentials show an error
- [x] Log out button on the board

Tests: backend tests (login success, wrong password, `/api/me` with and without session, logout); component tests for the sign in flow; Playwright (cannot see the board signed out, sign in, sign out, wrong credentials).

Success: the board is only reachable after signing in with `user` / `password`, and signing out returns to the login screen.

## Part 5: Database modeling

- [x] Propose the schema and document it in docs/DATABASE.md
- [x] Save the schema as JSON in docs/schema.json
- [x] User sign off on the approach (JSON document per user, agreed before starting)

Success: docs/DATABASE.md describes tables, the board JSON shape and the reasoning.

## Part 6: Backend

- [x] Database is created on startup if it does not exist
- [x] The `user` account and a default board are created on first sign in
- [x] `GET /api/board` and `PUT /api/board`, both requiring a session
- [x] Board validation: every card id in a column exists in `cards`, and each card is in exactly one column

Tests: backend unit tests for database creation, default board, read, replace, persistence across app restarts, rejection of an inconsistent board, 401 without session, isolation between two users.

Success: all backend tests pass against a temporary database.

## Part 7: Frontend + Backend

- [x] Frontend loads the board from `GET /api/board` after sign in
- [x] Every board change is saved with `PUT /api/board`, in the order the changes were made
- [x] Remove the hardcoded demo data from the frontend; the default board now comes from the backend

Tests: component tests with a mocked API (loads board, saves after a change, save order); Playwright (a card added, edited, moved or deleted and a renamed column all survive a page reload).

Success: the board is persistent across reloads and container restarts.

## Part 8: AI connectivity

- [x] OpenRouter client in the backend, reading `OPENROUTER_API_KEY` from the environment
- [x] `.env` is passed to the container by compose
- [x] Live "2+2" connectivity test passes (needs the API key)

Tests: a live test, skipped when `OPENROUTER_API_KEY` is not set, that asks "What is 2+2?" and expects "4" in the reply.

Success: the live test passes with a real key.

## Part 9: AI with board context and Structured Outputs

- [x] `POST /api/chat` takes the conversation history, adds the board JSON to the system prompt and calls the model
- [x] The model answers with Structured Outputs: `reply` (text) and `board` (full board or null)
- [x] A returned board is validated, saved, and sent back to the client
- [x] An invalid board from the model is not saved; the user gets the reply plus a note that the board was not changed
- [x] Live tests pass: a question leaves the board alone, and the model can add a card (needs the API key)

Tests: backend tests with the AI call mocked (reply only, board update saved, several new cards, move/edit/delete/rename, invalid board not saved, history passed through, AI failure reported, 401 without session); live tests, skipped without a key.

Success: mocked tests pass; the live tests show a real board update.

The request sets `provider.require_parameters`, so a provider that cannot enforce Structured Outputs fails loudly rather than returning free text.

## Part 10: AI chat sidebar

- [x] Sidebar chat widget: message list, input, pending state, error state
- [x] Sidebar can be opened and closed; the conversation is kept while it is closed
- [x] When the response includes a board, the board on screen updates without a reload
- [x] Try it with a real key: ask the assistant to create, edit and move cards

Tests: component tests with a mocked API (send a message, reply shown, board updated from the response, error shown, pending state); Playwright with the chat endpoint mocked at the network level (message round trip, board refresh).

Success: with a real key, asking the assistant to create, edit or move cards changes the board on screen.
