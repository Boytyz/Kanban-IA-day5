# Project plan

Each part lists its substeps as a checklist, the tests to write, and the success criteria. A part is done when every box is ticked and its success criteria are met.

## Status

Two stages:

- Version 1, the MVP (Parts 1 to 10 below): one hardcoded user and one board. Built, verified, and declared finished by the user on 2026-12-12. Parts 1 to 10 are kept as written; where they say "the board" or "hardcoded", Version 2 has replaced it.
- Version 2 (at the end of this document): accounts, several boards per user, sharing, richer cards. Asked for by the user on 2026-12-14 ("improve the project significantly: user management, several boards per user, and many other features, understandable by everyone"). In progress; see its checklist.

Model: the app uses `nvidia/nemotron-3.5-super-vl:free` instead of the course's `openai/gpt-oss-120b`, because the OpenRouter account has no credits and gpt-oss-120b has no free variant (OpenRouter answered 402 "Insufficient credits"). gpt-oss-120b is listed by OpenRouter as supporting Structured Outputs but has not been tried here. To switch back, change `MODEL` in backend/app/ai.py. Free models are rate limited by OpenRouter.

## Decisions agreed with the user

- Card editing (title and details) is added to the frontend in Part 3; the starting demo only supports add, delete and move.
- The board is stored as one JSON document per user in SQLite (tables `users`, `boards`, `sessions`). See docs/DATABASE.md.
- Sign in is checked by the backend (`POST /api/login`), which sets a session cookie. In Version 1 the credentials were hardcoded to `user` / `password`; Version 2 keeps that account as the first administrator.
- The frontend is a Next.js static export (`output: "export"`) served by FastAPI.
- Chat history lives in frontend memory only; it is not persisted.
- The AI returns the full updated board; the backend validates it and saves it.
- No git commits unless the user asks.
- Docs stay in English.

## Architecture

```
Browser --> FastAPI (port 8000)
              /api/*   JSON API (accounts, boards, sharing, activity, chat)
              /        static Next.js export
              SQLite file in a Docker volume
              OpenRouter for chat (model: see Status)
```

The routes are listed in backend/AGENTS.md. Version 1 had seven: health, login, logout, me, `GET` and `PUT /api/board`, and `POST /api/chat`; Version 2 replaced the last three with routes under `/api/boards/{id}`.

Local runs without Docker: `uv run` for the backend and `npm` for the frontend. Playwright starts the backend itself, serving the built frontend, on port 8010 with a throwaway database.

## Part 1: Plan

- [x] Review AGENTS.md, this plan and the existing frontend
- [x] Agree open questions with the user
- [x] Enrich this document with substeps, tests and success criteria
- [x] Create frontend/AGENTS.md describing the existing code
- [x] User checks and approves the plan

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

## Version 2: a project management app for everyone

Goal: turn the MVP into an app a team can really use, without losing its simplicity. The API, the data model and the code layout are described in the AGENTS.md files and in docs/DATABASE.md; this section only tracks what is done and what is next.

### Decisions

- Accounts have a password (scrypt, standard library) and a role: `admin` or `member`. Anyone can create a member account. The demo account `user` / `password` stays, as the first administrator.
- Boards stay one JSON document each. A user owns any number of boards; `board_members` shares a board with an `editor` or a `viewer`.
- Columns are no longer fixed: they can be added, deleted and reordered. "Done" is a flag on a column, not a column id.
- Each save names the board version it started from; a stale save is refused (409) and the page reloads the board.
- The AI may now change columns as well as cards. It does not see checklists or card limits; they are kept for it.
- Pages are kept in the URL hash (`#/boards/3`), so the frontend stays one static file.
- An existing Version 1 database is upgraded on startup; nothing is lost.

### Done (2026-12-14)

- [x] Accounts: create account, sign in, change name and password, delete account
- [x] Administration: list users, change roles, reset passwords, delete users; the last administrator is protected
- [x] Several boards per user: list with progress, create from six templates, rename, describe, duplicate, delete
- [x] A welcome board for every new account that explains the app card by card
- [x] Sharing: invite by username as editor or viewer, change role, remove, leave; viewers get a read-only board
- [x] Columns: add, rename, move left and right, card limit with a warning, done flag, delete
- [x] Cards: priority, due date (overdue is highlighted), labels, person in charge, checklist; edited in a dialog; can be moved from the dialog
- [x] Search and filters (text, priority, person, overdue only)
- [x] Undo (button and Ctrl+Z), including changes made by the AI
- [x] Activity log per board, written from the difference between two saves
- [x] AI: sees the members and today's date, can set the new card fields, can add, rename, reorder and delete columns
- [x] Upgrade of a Version 1 database

Verified: 70 backend tests, 76 frontend unit tests and 21 end to end tests pass. The Docker image builds and, started on a copy of the real Version 1 data volume, serves the app with the old board intact.

Live AI: after the OpenRouter key was renewed on 2026-12-14, the three live tests pass, and in the running container the assistant added a column between two others and an urgent card with a due date and a label, from one request written in French. Both changes appeared in the activity log.

The container on port 8000 was rebuilt with Version 2 on 2026-12-14 and the Version 1 board was carried over. The Version 1 database is kept in `backups/pm-v1-2026-12-14.db`, next to `pm/`.

### Next

- [ ] Shared boards refresh by themselves when someone else changes them
- [ ] "My work": the cards assigned to me and the due dates, across all boards
- [ ] Comments on cards
- [ ] A list or calendar view of a board by due date
- [ ] Interface in French as well as English
- [ ] Export and import of a board (JSON, CSV)
- [ ] Archive instead of delete, for cards and boards
- [ ] A help page: what a board, a column and a card are, and the keyboard shortcuts
- [ ] Dark mode
