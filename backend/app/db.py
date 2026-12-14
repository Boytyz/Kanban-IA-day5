import secrets
import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path

from app import templates
from app.models import Activity, Board, BoardRole, BoardSummary, Member, User, UserSummary
from app.security import hash_password

# The account that exists on a fresh install. It is an admin.
DEMO_USERNAME = "user"
DEMO_PASSWORD = "password"

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS boards (
    id INTEGER PRIMARY KEY,
    owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    data TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS board_members (
    board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role TEXT NOT NULL,
    PRIMARY KEY (board_id, user_id)
);
CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS activity (
    id INTEGER PRIMARY KEY,
    board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
    actor TEXT NOT NULL,
    message TEXT NOT NULL,
    created_at TEXT NOT NULL
)
"""


class NotFound(Exception):
    """The thing asked for does not exist. Answered as a 404."""


class Conflict(Exception):
    """The change is not possible in the current state. Answered as a 409."""


@dataclass
class BoardRecord:
    id: int
    name: str
    description: str
    board: Board
    version: int
    role: BoardRole


def now() -> str:
    return datetime.now(UTC).isoformat(timespec="seconds")


@contextmanager
def connect(db_path: Path) -> Iterator[sqlite3.Connection]:
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    try:
        with conn:
            yield conn
    finally:
        conn.close()


def init_db(db_path: Path) -> None:
    """Create the tables, upgrade a version 1 database, and add the demo account."""
    db_path.parent.mkdir(parents=True, exist_ok=True)
    with connect(db_path) as conn:
        columns = {row["name"] for row in conn.execute("PRAGMA table_info(users)")}
        v1_rows = _take_v1_rows(conn) if columns and "password_hash" not in columns else None
        for statement in SCHEMA.split(";"):
            conn.execute(statement)
        if v1_rows:
            _insert_v1_rows(conn, *v1_rows)
        if conn.execute("SELECT 1 FROM users").fetchone() is None:
            user_id = _insert_user(conn, DEMO_USERNAME, DEMO_USERNAME, DEMO_PASSWORD, "admin")
            _insert_welcome_board(conn, user_id)


def _take_v1_rows(conn: sqlite3.Connection) -> tuple[list, list]:
    """Version 1 had one board per user and no passwords: read its rows and drop its tables."""
    conn.execute("BEGIN")
    users = conn.execute("SELECT id, username FROM users").fetchall()
    boards = conn.execute("SELECT user_id, data FROM boards").fetchall()
    for table in ("sessions", "boards", "users"):
        conn.execute(f"DROP TABLE {table}")
    return users, boards


def _insert_v1_rows(conn: sqlite3.Connection, users: list, boards: list) -> None:
    for user in users:
        # Only the demo account could sign in; any other row gets a password nobody knows.
        is_demo = user["username"] == DEMO_USERNAME
        conn.execute(
            "INSERT INTO users (id, username, display_name, password_hash, role, created_at)"
            " VALUES (?, ?, ?, ?, ?, ?)",
            (
                user["id"],
                user["username"],
                user["username"],
                hash_password(DEMO_PASSWORD if is_demo else secrets.token_urlsafe()),
                "admin" if is_demo else "member",
                now(),
            ),
        )
    for row in boards:
        board = Board.model_validate_json(row["data"])
        # Version 1 counted the cards of its last column, "Done", as finished.
        board.columns[-1].done = True
        _insert_board(conn, row["user_id"], "My board", "", board)


def _insert_user(
    conn: sqlite3.Connection, username: str, display_name: str, password: str, role: str
) -> int:
    return conn.execute(
        "INSERT INTO users (username, display_name, password_hash, role, created_at)"
        " VALUES (?, ?, ?, ?, ?)",
        (username, display_name, hash_password(password), role, now()),
    ).lastrowid


def _insert_board(
    conn: sqlite3.Connection, owner_id: int, name: str, description: str, board: Board
) -> int:
    return conn.execute(
        "INSERT INTO boards (owner_id, name, description, data, created_at, updated_at)"
        " VALUES (?, ?, ?, ?, ?, ?)",
        (owner_id, name, description, board.model_dump_json(), now(), now()),
    ).lastrowid


def _insert_welcome_board(conn: sqlite3.Connection, owner_id: int) -> None:
    _insert_board(
        conn, owner_id, templates.WELCOME_NAME, templates.WELCOME_DESCRIPTION,
        templates.build("welcome"),
    )


def _insert_activity(
    conn: sqlite3.Connection, board_id: int, actor: str, messages: list[str]
) -> None:
    conn.executemany(
        "INSERT INTO activity (board_id, actor, message, created_at) VALUES (?, ?, ?, ?)",
        [(board_id, actor, message, now()) for message in messages],
    )


# --- Users and sessions ----------------------------------------------------


def create_user(db_path: Path, username: str, display_name: str, password: str) -> int:
    """Create a member with a welcome board."""
    with connect(db_path) as conn:
        if conn.execute("SELECT 1 FROM users WHERE username = ?", (username,)).fetchone():
            raise Conflict("This username is already taken")
        user_id = _insert_user(conn, username, display_name, password, "member")
        _insert_welcome_board(conn, user_id)
        return user_id


def get_password_hash(db_path: Path, username: str) -> tuple[int, str] | None:
    """Return (user id, password hash) for a username, or None."""
    with connect(db_path) as conn:
        row = conn.execute(
            "SELECT id, password_hash FROM users WHERE username = ?", (username,)
        ).fetchone()
    return (row["id"], row["password_hash"]) if row else None


def create_session(db_path: Path, user_id: int) -> str:
    token = secrets.token_urlsafe(32)
    with connect(db_path) as conn:
        conn.execute("INSERT INTO sessions (token, user_id) VALUES (?, ?)", (token, user_id))
    return token


def get_session_user(db_path: Path, token: str) -> User | None:
    with connect(db_path) as conn:
        row = conn.execute(
            "SELECT users.id, users.username, users.display_name, users.role FROM sessions"
            " JOIN users ON users.id = sessions.user_id WHERE sessions.token = ?",
            (token,),
        ).fetchone()
    if row is None:
        return None
    return User(
        id=row["id"], username=row["username"], displayName=row["display_name"], role=row["role"]
    )


def delete_session(db_path: Path, token: str) -> None:
    with connect(db_path) as conn:
        conn.execute("DELETE FROM sessions WHERE token = ?", (token,))


def list_users(db_path: Path) -> list[UserSummary]:
    with connect(db_path) as conn:
        rows = conn.execute(
            "SELECT username, display_name, role, created_at,"
            " (SELECT COUNT(*) FROM boards WHERE owner_id = users.id) AS board_count"
            " FROM users ORDER BY id"
        ).fetchall()
    return [
        UserSummary(
            username=row["username"],
            displayName=row["display_name"],
            role=row["role"],
            createdAt=row["created_at"],
            boardCount=row["board_count"],
        )
        for row in rows
    ]


def update_user(
    db_path: Path,
    username: str,
    display_name: str | None = None,
    password: str | None = None,
    role: str | None = None,
) -> None:
    """Change the given fields. Changing a password signs the user out everywhere."""
    with connect(db_path) as conn:
        user = _find_user(conn, username)
        if role == "member" and user["role"] == "admin" and _is_last_admin(conn):
            raise Conflict("The last administrator cannot become a member")
        if display_name is not None:
            conn.execute(
                "UPDATE users SET display_name = ? WHERE id = ?", (display_name, user["id"])
            )
        if role is not None:
            conn.execute("UPDATE users SET role = ? WHERE id = ?", (role, user["id"]))
        if password is not None:
            conn.execute(
                "UPDATE users SET password_hash = ? WHERE id = ?",
                (hash_password(password), user["id"]),
            )
            conn.execute("DELETE FROM sessions WHERE user_id = ?", (user["id"],))


def delete_user(db_path: Path, username: str) -> None:
    """Delete a user together with the boards they own."""
    with connect(db_path) as conn:
        user = _find_user(conn, username)
        if user["role"] == "admin" and _is_last_admin(conn):
            raise Conflict("The last administrator cannot be deleted")
        conn.execute("DELETE FROM users WHERE id = ?", (user["id"],))


def _find_user(conn: sqlite3.Connection, username: str) -> sqlite3.Row:
    user = conn.execute("SELECT id, role FROM users WHERE username = ?", (username,)).fetchone()
    if user is None:
        raise NotFound("There is no user with this username")
    return user


def _is_last_admin(conn: sqlite3.Connection) -> bool:
    (count,) = conn.execute("SELECT COUNT(*) FROM users WHERE role = 'admin'").fetchone()
    return count == 1


# --- Boards ----------------------------------------------------------------

# Boards the user `:user` can open, with the user's role on each.
_BOARDS_FOR_USER = """
SELECT boards.*, owner.display_name AS owner,
       CASE WHEN boards.owner_id = :user THEN 'owner' ELSE board_members.role END AS user_role
FROM boards
JOIN users AS owner ON owner.id = boards.owner_id
LEFT JOIN board_members
       ON board_members.board_id = boards.id AND board_members.user_id = :user
WHERE (boards.owner_id = :user OR board_members.user_id IS NOT NULL)
"""


def create_board(db_path: Path, owner_id: int, name: str, description: str, board: Board) -> int:
    with connect(db_path) as conn:
        return _insert_board(conn, owner_id, name, description, board)


def list_boards(db_path: Path, user_id: int) -> list[BoardSummary]:
    with connect(db_path) as conn:
        rows = conn.execute(
            _BOARDS_FOR_USER + " ORDER BY boards.updated_at DESC, boards.id DESC",
            {"user": user_id},
        ).fetchall()
    summaries = []
    for row in rows:
        board = Board.model_validate_json(row["data"])
        summaries.append(
            BoardSummary(
                id=row["id"],
                name=row["name"],
                description=row["description"],
                role=row["user_role"],
                owner=row["owner"],
                columnCount=len(board.columns),
                cardCount=len(board.cards),
                doneCount=sum(len(column.cardIds) for column in board.columns if column.done),
                updatedAt=row["updated_at"],
            )
        )
    return summaries


def get_board(db_path: Path, board_id: int, user_id: int) -> BoardRecord | None:
    """Return the board if the user owns it or is a member of it."""
    with connect(db_path) as conn:
        row = conn.execute(
            _BOARDS_FOR_USER + " AND boards.id = :board", {"user": user_id, "board": board_id}
        ).fetchone()
    if row is None:
        return None
    return BoardRecord(
        id=row["id"],
        name=row["name"],
        description=row["description"],
        board=Board.model_validate_json(row["data"]),
        version=row["version"],
        role=row["user_role"],
    )


def save_board(
    db_path: Path, board_id: int, board: Board, version: int, actor: str, changes: list[str]
) -> int | None:
    """Save the board if `version` is still the stored one, and log the changes.

    Returns the new version, or None if someone else saved in between.
    """
    with connect(db_path) as conn:
        updated = conn.execute(
            "UPDATE boards SET data = ?, version = version + 1, updated_at = ?"
            " WHERE id = ? AND version = ?",
            (board.model_dump_json(), now(), board_id, version),
        ).rowcount
        if not updated:
            return None
        _insert_activity(conn, board_id, actor, changes)
    return version + 1


def update_board_meta(
    db_path: Path, board_id: int, name: str | None, description: str | None
) -> None:
    with connect(db_path) as conn:
        if name is not None:
            conn.execute("UPDATE boards SET name = ? WHERE id = ?", (name, board_id))
        if description is not None:
            conn.execute("UPDATE boards SET description = ? WHERE id = ?", (description, board_id))


def delete_board(db_path: Path, board_id: int) -> None:
    with connect(db_path) as conn:
        conn.execute("DELETE FROM boards WHERE id = ?", (board_id,))


def list_members(db_path: Path, board_id: int) -> list[Member]:
    """The owner first, then the people the board is shared with."""
    with connect(db_path) as conn:
        rows = conn.execute(
            "SELECT users.username, users.display_name, 'owner' AS role FROM boards"
            " JOIN users ON users.id = boards.owner_id WHERE boards.id = ?"
            " UNION ALL"
            " SELECT users.username, users.display_name, board_members.role FROM board_members"
            " JOIN users ON users.id = board_members.user_id WHERE board_members.board_id = ?",
            (board_id, board_id),
        ).fetchall()
    return [
        Member(username=row["username"], displayName=row["display_name"], role=row["role"])
        for row in rows
    ]


def set_member(db_path: Path, board_id: int, username: str, role: str) -> None:
    """Share the board with a user, or change their role."""
    with connect(db_path) as conn:
        user = _find_user(conn, username)
        conn.execute(
            "INSERT INTO board_members (board_id, user_id, role) VALUES (?, ?, ?)"
            " ON CONFLICT (board_id, user_id) DO UPDATE SET role = excluded.role",
            (board_id, user["id"], role),
        )


def remove_member(db_path: Path, board_id: int, username: str) -> None:
    with connect(db_path) as conn:
        conn.execute(
            "DELETE FROM board_members WHERE board_id = ?"
            " AND user_id = (SELECT id FROM users WHERE username = ?)",
            (board_id, username),
        )


def log_activity(db_path: Path, board_id: int, actor: str, message: str) -> None:
    with connect(db_path) as conn:
        _insert_activity(conn, board_id, actor, [message])


def list_activity(db_path: Path, board_id: int) -> list[Activity]:
    """The latest 100 entries, newest first."""
    with connect(db_path) as conn:
        rows = conn.execute(
            "SELECT actor, message, created_at FROM activity WHERE board_id = ?"
            " ORDER BY id DESC LIMIT 100",
            (board_id,),
        ).fetchall()
    return [
        Activity(actor=row["actor"], message=row["message"], createdAt=row["created_at"])
        for row in rows
    ]
