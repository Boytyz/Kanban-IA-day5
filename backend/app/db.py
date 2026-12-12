import json
import secrets
import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

from app.default_board import DEFAULT_BOARD
from app.models import Board

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    username TEXT NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS boards (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL UNIQUE REFERENCES users(id),
    data TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id)
);
"""


@contextmanager
def connect(db_path: Path) -> Iterator[sqlite3.Connection]:
    conn = sqlite3.connect(db_path)
    try:
        with conn:
            yield conn
    finally:
        conn.close()


def init_db(db_path: Path) -> None:
    db_path.parent.mkdir(parents=True, exist_ok=True)
    with connect(db_path) as conn:
        conn.executescript(SCHEMA)


def create_session(db_path: Path, username: str) -> str:
    """Create the user and their board if needed, and return a new session token."""
    token = secrets.token_urlsafe(32)
    with connect(db_path) as conn:
        conn.execute("INSERT OR IGNORE INTO users (username) VALUES (?)", (username,))
        (user_id,) = conn.execute(
            "SELECT id FROM users WHERE username = ?", (username,)
        ).fetchone()
        conn.execute(
            "INSERT OR IGNORE INTO boards (user_id, data) VALUES (?, ?)",
            (user_id, json.dumps(DEFAULT_BOARD)),
        )
        conn.execute(
            "INSERT INTO sessions (token, user_id) VALUES (?, ?)", (token, user_id)
        )
    return token


def get_session_user(db_path: Path, token: str) -> tuple[int, str] | None:
    """Return (user id, username) for a session token, or None."""
    with connect(db_path) as conn:
        return conn.execute(
            "SELECT users.id, users.username FROM sessions"
            " JOIN users ON users.id = sessions.user_id WHERE sessions.token = ?",
            (token,),
        ).fetchone()


def delete_session(db_path: Path, token: str) -> None:
    with connect(db_path) as conn:
        conn.execute("DELETE FROM sessions WHERE token = ?", (token,))


def get_board(db_path: Path, user_id: int) -> Board:
    with connect(db_path) as conn:
        (data,) = conn.execute(
            "SELECT data FROM boards WHERE user_id = ?", (user_id,)
        ).fetchone()
    return Board.model_validate_json(data)


def save_board(db_path: Path, user_id: int, board: Board) -> None:
    with connect(db_path) as conn:
        conn.execute(
            "UPDATE boards SET data = ? WHERE user_id = ?",
            (board.model_dump_json(), user_id),
        )
