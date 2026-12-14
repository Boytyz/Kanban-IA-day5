"""A database written by version 1 (one board per user, no passwords) is upgraded in place."""

import json
import os
import sqlite3
from pathlib import Path

from fastapi.testclient import TestClient

from app.main import create_app

V1_SCHEMA = """
CREATE TABLE users (id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE);
CREATE TABLE boards (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL UNIQUE REFERENCES users(id),
    data TEXT NOT NULL
);
CREATE TABLE sessions (token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id));
"""

V1_BOARD = {
    "columns": [
        {"id": "col-backlog", "title": "My ideas", "cardIds": ["card-1"]},
        {"id": "col-done", "title": "Done", "cardIds": []},
    ],
    "cards": {"card-1": {"id": "card-1", "title": "Kept card", "details": "From version 1"}},
}


def test_version_1_database_is_upgraded(app_env):
    db_path = Path(os.environ["DB_PATH"])
    db_path.parent.mkdir(parents=True)
    with sqlite3.connect(db_path) as conn:
        conn.executescript(V1_SCHEMA)
        conn.execute("INSERT INTO users (id, username) VALUES (1, 'user'), (2, 'someone-else')")
        conn.execute(
            "INSERT INTO boards (user_id, data) VALUES (1, ?), (2, ?)",
            (json.dumps(V1_BOARD), json.dumps(V1_BOARD)),
        )
        conn.execute("INSERT INTO sessions (token, user_id) VALUES ('old-token', 1)")
    conn.close()

    client = TestClient(create_app())
    assert client.post(
        "/api/login", json={"username": "user", "password": "password"}
    ).status_code == 204
    assert client.get("/api/me").json()["role"] == "admin"

    (summary,) = client.get("/api/boards").json()
    assert summary["name"] == "My board"
    board = client.get(f"/api/boards/{summary['id']}").json()["board"]
    assert board["columns"][0]["title"] == "My ideas"
    assert board["cards"]["card-1"]["title"] == "Kept card"
    assert board["cards"]["card-1"]["priority"] == "none"
    assert [column["done"] for column in board["columns"]] == [False, True]

    users = client.get("/api/users").json()
    assert [(user["username"], user["role"]) for user in users] == [
        ("user", "admin"),
        ("someone-else", "member"),
    ]

    # Starting again changes nothing.
    again = TestClient(create_app())
    again.post("/api/login", json={"username": "user", "password": "password"})
    assert len(again.get("/api/boards").json()) == 1
