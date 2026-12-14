# Database

SQLite, one file (`DB_PATH`, default `data/pm.db`; in Docker `/app/data/pm.db` on the `pm-data` volume). The tables are created on startup if they do not exist. The schema is also in docs/schema.json.

## Tables

```sql
CREATE TABLE users (
    id INTEGER PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,       -- lower case
    display_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,         -- "salt$hash", scrypt, both in hex
    role TEXT NOT NULL,                  -- 'admin' or 'member'
    created_at TEXT NOT NULL
);
CREATE TABLE boards (
    id INTEGER PRIMARY KEY,
    owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    data TEXT NOT NULL,                  -- the board as JSON
    version INTEGER NOT NULL DEFAULT 1,  -- incremented by every save
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE TABLE board_members (
    board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role TEXT NOT NULL,                  -- 'editor' or 'viewer'
    PRIMARY KEY (board_id, user_id)
);
CREATE TABLE sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE activity (
    id INTEGER PRIMARY KEY,
    board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
    actor TEXT NOT NULL,                 -- a display name, kept even if the user is deleted
    message TEXT NOT NULL,
    created_at TEXT NOT NULL
);
```

- `users` - one row per account. A fresh database gets the administrator `user` / `password`.
- `boards` - any number per user. The owner is not listed in `board_members`.
- `board_members` - the people a board is shared with, and what they may do.
- `sessions` - one row per signed-in browser; the token is the value of the `session` cookie. Deleted on log out and when the password changes.
- `activity` - what changed on a board, in plain words, one row per change.

Dates are ISO 8601 text in UTC. Foreign keys are enforced (`PRAGMA foreign_keys = ON` on every connection), so deleting a user deletes their boards, memberships and sessions.

## Board JSON

`boards.data` holds the whole board, in the same shape the frontend uses:

```json
{
  "columns": [
    { "id": "col-1", "title": "To do", "cardIds": ["card-1"], "wipLimit": null, "done": false }
  ],
  "cards": {
    "card-1": {
      "id": "card-1",
      "title": "Book the venue",
      "details": "...",
      "priority": "high",
      "dueDate": "2027-01-31",
      "labels": ["event"],
      "assignee": "alice",
      "checklist": [{ "id": "item-1", "text": "Ask for quotes", "done": true }]
    }
  }
}
```

The order of `columns` and of each `cardIds` is the order on screen. Every write is validated first: column ids are unique, each card is in exactly one column, and each key of `cards` equals the card's `id`. Only `id`, `title` (and `cardIds` for a column) are required; the other fields have defaults, which is how boards written by version 1 still load.

## Why one JSON document per board

- The board is always read and written whole: the frontend loads it once and saves it after each change, and the AI receives and returns the full board.
- Order is part of the data. As arrays in JSON it needs no position columns and no reordering queries.
- A board is small (a few kilobytes), so rewriting it on each change costs nothing.

The costs: cards cannot be queried with SQL across boards, and two people cannot edit the same board at the same instant. The second is handled with `boards.version`: a save names the version it started from and is refused (409) if someone else saved in between.

## Upgrade from version 1

Version 1 had `users(id, username)`, one board per user and no passwords. `db.init_db` recognises it by the missing `password_hash` column, and in one transaction reads the old rows, drops the old tables, creates the new ones and inserts the rows again: `user` becomes the administrator with the password `password`, each board is kept as "My board" with its last column marked as done. Sessions are dropped, so people sign in again.
