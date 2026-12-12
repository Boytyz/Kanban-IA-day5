import copy
import os
import sqlite3
from pathlib import Path

from fastapi.testclient import TestClient

from app import db
from app.default_board import DEFAULT_BOARD
from app.main import create_app


def test_database_is_created_on_startup(app_env):
    db_path = Path(os.environ["DB_PATH"])
    assert not db_path.exists()
    create_app()
    assert db_path.exists()
    with sqlite3.connect(db_path) as conn:
        tables = {row[0] for row in conn.execute("SELECT name FROM sqlite_master")}
    assert {"users", "boards", "sessions"} <= tables


def test_board_requires_a_session(client):
    assert client.get("/api/board").status_code == 401
    assert client.put("/api/board", json=DEFAULT_BOARD).status_code == 401


def test_new_user_gets_the_default_board(signed_in):
    response = signed_in.get("/api/board")
    assert response.status_code == 200
    assert response.json() == DEFAULT_BOARD


def test_board_can_be_replaced(signed_in):
    board = copy.deepcopy(DEFAULT_BOARD)
    board["columns"][0]["title"] = "Ideas"
    board["columns"][0]["cardIds"] = ["card-2"]
    board["columns"][4]["cardIds"].append("card-1")
    board["cards"]["card-1"]["title"] = "Edited"

    assert signed_in.put("/api/board", json=board).status_code == 204
    assert signed_in.get("/api/board").json() == board


def test_board_persists_across_an_app_restart(signed_in):
    board = copy.deepcopy(DEFAULT_BOARD)
    board["columns"][1]["title"] = "Research"
    signed_in.put("/api/board", json=board)

    restarted = TestClient(create_app())
    restarted.post("/api/login", json={"username": "user", "password": "password"})
    assert restarted.get("/api/board").json() == board


def test_signing_in_again_keeps_the_board(signed_in):
    board = copy.deepcopy(DEFAULT_BOARD)
    board["columns"][2]["title"] = "Doing"
    signed_in.put("/api/board", json=board)

    signed_in.post("/api/logout")
    signed_in.post("/api/login", json={"username": "user", "password": "password"})
    assert signed_in.get("/api/board").json() == board


def test_card_missing_from_cards_is_rejected(signed_in):
    board = copy.deepcopy(DEFAULT_BOARD)
    board["columns"][0]["cardIds"].append("card-ghost")
    assert signed_in.put("/api/board", json=board).status_code == 422
    assert signed_in.get("/api/board").json() == DEFAULT_BOARD


def test_card_not_in_any_column_is_rejected(signed_in):
    board = copy.deepcopy(DEFAULT_BOARD)
    board["columns"][0]["cardIds"].remove("card-1")
    assert signed_in.put("/api/board", json=board).status_code == 422


def test_card_in_two_columns_is_rejected(signed_in):
    board = copy.deepcopy(DEFAULT_BOARD)
    board["columns"][1]["cardIds"].append("card-1")
    assert signed_in.put("/api/board", json=board).status_code == 422


def test_card_key_must_match_its_id(signed_in):
    board = copy.deepcopy(DEFAULT_BOARD)
    board["cards"]["card-1"]["id"] = "card-2"
    assert signed_in.put("/api/board", json=board).status_code == 422


def test_each_user_has_their_own_board(signed_in):
    """The database supports several users even though only one can sign in."""
    db_path = Path(os.environ["DB_PATH"])
    other_token = db.create_session(db_path, "someone-else")

    board = copy.deepcopy(DEFAULT_BOARD)
    board["columns"][0]["title"] = "Mine"
    signed_in.put("/api/board", json=board)

    other = TestClient(signed_in.app)
    other.cookies.set("session", other_token)
    assert other.get("/api/me").json() == {"username": "someone-else"}
    assert other.get("/api/board").json() == DEFAULT_BOARD
    assert signed_in.get("/api/board").json() == board
