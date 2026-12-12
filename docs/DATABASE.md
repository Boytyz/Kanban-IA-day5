# Database

SQLite, one file (`DB_PATH`, default `data/pm.db`; in Docker `/app/data/pm.db` on the `pm-data` volume). The tables are created on startup if they do not exist. The schema is also in docs/schema.json.

## Tables

```sql
CREATE TABLE users (
    id INTEGER PRIMARY KEY,
    username TEXT NOT NULL UNIQUE
);
CREATE TABLE boards (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL UNIQUE REFERENCES users(id),
    data TEXT NOT NULL            -- the board as JSON
);
CREATE TABLE sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id)
);
```

- `users` - one row per user. No password is stored: the MVP has a single hardcoded login, checked in code. The row is created on first sign in.
- `boards` - one board per user (`user_id` is unique). Dropping that constraint is all it takes to allow several boards per user later.
- `sessions` - one row per signed-in browser; the token is the value of the `session` cookie. Deleted on log out.

## Board JSON

`boards.data` holds the whole board, in the same shape the frontend uses:

```json
{
  "columns": [
    { "id": "col-backlog", "title": "Backlog", "cardIds": ["card-1", "card-2"] }
  ],
  "cards": {
    "card-1": { "id": "card-1", "title": "Align roadmap themes", "details": "..." }
  }
}
```

The order of `columns` and of each `cardIds` is the order on screen. Every write is validated first: each card must be in exactly one column, and each key of `cards` must equal the card's `id`.

## Why one JSON document per board

- The board is always read and written whole: the frontend loads it once and saves it after each change, and the AI receives and returns the full board.
- Order is part of the data. As arrays in JSON it needs no position columns and no reordering queries.
- A board is small (a few kilobytes), so rewriting it on each change costs nothing.

The cost is that cards cannot be queried with SQL across boards. If that is ever needed, `columns` and `cards` tables can be introduced and filled from the JSON.
