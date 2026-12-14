import os
import sqlite3
from pathlib import Path

from fastapi.testclient import TestClient

from app.main import create_app


def load(client, board_id):
    response = client.get(f"/api/boards/{board_id}")
    assert response.status_code == 200
    return response.json()


def save(client, board_id, board, version):
    return client.put(f"/api/boards/{board_id}", json={"board": board, "version": version})


def new_board(client, name="Roadmap", template="basic"):
    response = client.post("/api/boards", json={"name": name, "template": template})
    assert response.status_code == 201
    return response.json()


def test_database_is_created_on_startup(app_env):
    db_path = Path(os.environ["DB_PATH"])
    assert not db_path.exists()
    create_app()
    assert db_path.exists()
    with sqlite3.connect(db_path) as conn:
        tables = {row[0] for row in conn.execute("SELECT name FROM sqlite_master")}
    assert {"users", "boards", "board_members", "sessions", "activity"} <= tables


def test_boards_require_a_session(client):
    assert client.get("/api/boards").status_code == 401
    assert client.get("/api/boards/1").status_code == 401
    assert client.post("/api/boards", json={"name": "X"}).status_code == 401
    assert client.get("/api/templates").status_code == 401


# --- Several boards per user -----------------------------------------------


def test_new_account_starts_with_the_welcome_board(signed_in):
    (summary,) = signed_in.get("/api/boards").json()
    assert summary["name"] == "Welcome board"
    assert summary["role"] == "owner"
    assert summary["columnCount"] == 4
    assert summary["cardCount"] == 7
    assert summary["doneCount"] == 1


def test_creating_boards_from_templates(signed_in):
    templates = signed_in.get("/api/templates").json()
    assert {"basic", "project", "welcome"} <= {template["id"] for template in templates}

    created = new_board(signed_in, "Website", "project")
    assert created["name"] == "Website"
    assert created["role"] == "owner"
    assert created["version"] == 1
    assert [column["title"] for column in created["board"]["columns"]] == [
        "Backlog", "To do", "In progress", "Review", "Done",
    ]
    assert [column["done"] for column in created["board"]["columns"]] == [
        False, False, False, False, True,
    ]
    assert created["board"]["cards"] == {}
    assert created["members"] == [{"username": "user", "displayName": "user", "role": "owner"}]

    names = [board["name"] for board in signed_in.get("/api/boards").json()]
    assert sorted(names) == ["Website", "Welcome board"]


def test_board_name_is_required_and_template_must_exist(signed_in):
    assert signed_in.post("/api/boards", json={"name": "  "}).status_code == 422
    assert signed_in.post("/api/boards", json={"name": "X", "template": "nope"}).status_code == 422


def test_renaming_and_describing_a_board(signed_in):
    board_id = new_board(signed_in)["id"]
    response = signed_in.patch(
        f"/api/boards/{board_id}", json={"name": "Roadmap 2027", "description": "Next year"}
    )
    assert response.status_code == 204
    detail = load(signed_in, board_id)
    assert (detail["name"], detail["description"]) == ("Roadmap 2027", "Next year")

    # Fields that are left out keep their value.
    signed_in.patch(f"/api/boards/{board_id}", json={"description": ""})
    detail = load(signed_in, board_id)
    assert (detail["name"], detail["description"]) == ("Roadmap 2027", "")


def test_deleting_a_board(signed_in):
    board_id = new_board(signed_in)["id"]
    assert signed_in.delete(f"/api/boards/{board_id}").status_code == 204
    assert signed_in.get(f"/api/boards/{board_id}").status_code == 404
    assert len(signed_in.get("/api/boards").json()) == 1


def test_duplicating_a_board(signed_in, board_id):
    original = load(signed_in, board_id)
    response = signed_in.post(f"/api/boards/{board_id}/duplicate")
    assert response.status_code == 201
    copy = response.json()
    assert copy["id"] != board_id
    assert copy["name"] == "Welcome board (copy)"
    assert copy["board"] == original["board"]

    # The copy is independent of the original.
    copy["board"]["columns"][0]["title"] = "Changed"
    assert save(signed_in, copy["id"], copy["board"], copy["version"]).status_code == 200
    assert load(signed_in, board_id)["board"] == original["board"]


# --- Board content ---------------------------------------------------------


def test_saving_a_board(signed_in, board_id):
    detail = load(signed_in, board_id)
    board = detail["board"]
    board["columns"][0]["title"] = "Ideas"
    moved = board["columns"][0]["cardIds"].pop(0)
    board["columns"][3]["cardIds"].append(moved)
    board["cards"][moved]["title"] = "Edited"

    response = save(signed_in, board_id, board, detail["version"])
    assert response.status_code == 200
    assert response.json() == {"version": detail["version"] + 1}
    assert load(signed_in, board_id)["board"] == board


def test_card_fields(signed_in, board_id):
    detail = load(signed_in, board_id)
    board = detail["board"]
    card_id = board["columns"][0]["cardIds"][0]
    # A card needs only an id and a title; the other fields have defaults.
    assert board["cards"][card_id]["priority"] == "none"
    assert board["cards"][card_id]["dueDate"] is None
    assert board["cards"][card_id]["labels"] == []
    assert board["cards"][card_id]["checklist"] == []

    board["cards"][card_id] |= {
        "priority": "urgent",
        "dueDate": "2027-01-31",
        "labels": ["design", "web"],
        "assignee": "user",
        "checklist": [{"id": "item-1", "text": "Sketch", "done": True}],
    }
    board["columns"][1]["wipLimit"] = 3
    board["columns"][1]["done"] = True
    assert save(signed_in, board_id, board, detail["version"]).status_code == 200
    assert load(signed_in, board_id)["board"] == board
    # The summary counts the cards of every done column.
    assert signed_in.get("/api/boards").json()[0]["doneCount"] == 3

    board["cards"][card_id]["priority"] = "enormous"
    assert save(signed_in, board_id, board, detail["version"] + 1).status_code == 422
    board["cards"][card_id]["priority"] = "low"
    board["cards"][card_id]["dueDate"] = "next week"
    assert save(signed_in, board_id, board, detail["version"] + 1).status_code == 422


def test_columns_can_be_added_removed_and_reordered(signed_in):
    detail = new_board(signed_in)
    board = detail["board"]
    board["columns"].append({"id": "col-new", "title": "Archive", "cardIds": []})
    board["columns"].reverse()
    del board["columns"][1]
    assert save(signed_in, detail["id"], board, 1).status_code == 200
    titles = [column["title"] for column in load(signed_in, detail["id"])["board"]["columns"]]
    assert titles == ["Archive", "In progress", "To do"]


def test_board_persists_across_an_app_restart(signed_in, board_id):
    detail = load(signed_in, board_id)
    detail["board"]["columns"][1]["title"] = "Research"
    save(signed_in, board_id, detail["board"], detail["version"])

    restarted = TestClient(create_app())
    restarted.post("/api/login", json={"username": "user", "password": "password"})
    assert load(restarted, board_id)["board"] == detail["board"]


def test_inconsistent_boards_are_rejected(signed_in, board_id):
    detail = load(signed_in, board_id)

    def status(change):
        board = load(signed_in, board_id)["board"]
        change(board)
        return save(signed_in, board_id, board, detail["version"]).status_code

    first = detail["board"]["columns"][0]["cardIds"][0]
    second = detail["board"]["columns"][0]["cardIds"][1]

    # A card listed in a column but missing from `cards`.
    assert status(lambda board: board["columns"][0]["cardIds"].append("card-ghost")) == 422
    # A card that is in no column.
    assert status(lambda board: board["columns"][0]["cardIds"].remove(first)) == 422
    # A card in two columns.
    assert status(lambda board: board["columns"][1]["cardIds"].append(first)) == 422
    # A `cards` key that disagrees with the card's id.
    assert status(lambda board: board["cards"][first].update(id=second)) == 422
    # Two columns with the same id.
    assert status(lambda board: board["columns"].append(dict(board["columns"][0]))) == 422

    assert load(signed_in, board_id) == detail


def test_saving_from_a_stale_version_is_refused(signed_in, board_id):
    detail = load(signed_in, board_id)
    board = detail["board"]
    board["columns"][0]["title"] = "First"
    assert save(signed_in, board_id, board, detail["version"]).status_code == 200

    board["columns"][0]["title"] = "Second"
    stale = save(signed_in, board_id, board, detail["version"])
    assert stale.status_code == 409
    assert load(signed_in, board_id)["board"]["columns"][0]["title"] == "First"


# --- Privacy and sharing ---------------------------------------------------


def test_boards_are_private_by_default(signed_in, board_id, register):
    alice = register("alice")
    detail = load(signed_in, board_id)

    assert [board["name"] for board in alice.get("/api/boards").json()] == ["Welcome board"]
    assert alice.get("/api/boards").json()[0]["id"] != board_id
    assert alice.get(f"/api/boards/{board_id}").status_code == 404
    assert save(alice, board_id, detail["board"], detail["version"]).status_code == 404
    assert alice.delete(f"/api/boards/{board_id}").status_code == 404
    assert alice.post(f"/api/boards/{board_id}/duplicate").status_code == 404
    assert alice.get(f"/api/boards/{board_id}/activity").status_code == 404


def test_sharing_with_a_viewer(signed_in, board_id, register):
    alice = register("alice")
    response = signed_in.put(f"/api/boards/{board_id}/members/alice", json={"role": "viewer"})
    assert response.status_code == 204

    shared = [board for board in alice.get("/api/boards").json() if board["id"] == board_id]
    assert shared[0]["role"] == "viewer"
    assert shared[0]["owner"] == "user"

    detail = load(alice, board_id)
    assert detail["role"] == "viewer"
    assert detail["members"] == [
        {"username": "user", "displayName": "user", "role": "owner"},
        {"username": "alice", "displayName": "alice", "role": "viewer"},
    ]
    assert save(alice, board_id, detail["board"], detail["version"]).status_code == 403
    assert alice.patch(f"/api/boards/{board_id}", json={"name": "Mine"}).status_code == 403
    assert alice.delete(f"/api/boards/{board_id}").status_code == 403


def test_sharing_with_an_editor(signed_in, board_id, register):
    alice = register("alice")
    signed_in.put(f"/api/boards/{board_id}/members/alice", json={"role": "viewer"})
    # Sharing again changes the role.
    signed_in.put(f"/api/boards/{board_id}/members/alice", json={"role": "editor"})

    detail = load(alice, board_id)
    assert detail["role"] == "editor"
    detail["board"]["columns"][0]["title"] = "Edited by Alice"
    assert save(alice, board_id, detail["board"], detail["version"]).status_code == 200
    assert load(signed_in, board_id)["board"]["columns"][0]["title"] == "Edited by Alice"

    # Editors change the content, not the board itself or who can see it.
    assert alice.patch(f"/api/boards/{board_id}", json={"name": "Mine"}).status_code == 403
    assert alice.delete(f"/api/boards/{board_id}").status_code == 403
    assert alice.put(
        f"/api/boards/{board_id}/members/alice", json={"role": "viewer"}
    ).status_code == 403


def test_sharing_rules(signed_in, board_id):
    def share(username, role="editor"):
        return signed_in.put(
            f"/api/boards/{board_id}/members/{username}", json={"role": role}
        ).status_code

    assert share("nobody") == 404
    assert share("user") == 409  # the owner
    assert share("user", "owner") == 422


def test_removing_a_member_and_leaving(signed_in, board_id, register):
    alice = register("alice")
    bob = register("bob")
    for name in ("alice", "bob"):
        signed_in.put(f"/api/boards/{board_id}/members/{name}", json={"role": "editor"})

    # A member cannot remove someone else, but can leave.
    assert alice.delete(f"/api/boards/{board_id}/members/bob").status_code == 403
    assert alice.delete(f"/api/boards/{board_id}/members/alice").status_code == 204
    assert alice.get(f"/api/boards/{board_id}").status_code == 404

    assert signed_in.delete(f"/api/boards/{board_id}/members/bob").status_code == 204
    assert bob.get(f"/api/boards/{board_id}").status_code == 404
    assert signed_in.delete(f"/api/boards/{board_id}/members/user").status_code == 409
    assert len(load(signed_in, board_id)["members"]) == 1


def test_a_shared_board_can_be_copied_by_a_viewer(signed_in, board_id, register):
    alice = register("alice")
    signed_in.put(f"/api/boards/{board_id}/members/alice", json={"role": "viewer"})
    copy = alice.post(f"/api/boards/{board_id}/duplicate").json()
    assert copy["role"] == "owner"
    assert copy["members"] == [{"username": "alice", "displayName": "alice", "role": "owner"}]


def test_deleting_a_user_removes_their_boards_and_memberships(signed_in, board_id, register):
    alice = register("alice")
    alice_board = alice.get("/api/boards").json()[0]["id"]
    alice.put(f"/api/boards/{alice_board}/members/user", json={"role": "editor"})
    signed_in.put(f"/api/boards/{board_id}/members/alice", json={"role": "editor"})

    assert signed_in.delete("/api/users/alice").status_code == 204
    assert [board["id"] for board in signed_in.get("/api/boards").json()] == [board_id]
    assert len(load(signed_in, board_id)["members"]) == 1


# --- Activity --------------------------------------------------------------


def test_activity_describes_the_changes(signed_in, register):
    detail = new_board(signed_in, "Launch", "basic")
    board_id, board = detail["id"], detail["board"]
    todo, doing, done = board["columns"]

    board["cards"]["card-a"] = {"id": "card-a", "title": "Write the brief", "details": ""}
    todo["cardIds"].append("card-a")
    doing["title"] = "Doing"
    save(signed_in, board_id, board, 1)

    todo["cardIds"].remove("card-a")
    done["cardIds"].append("card-a")
    board["cards"]["card-a"]["priority"] = "high"
    board["columns"].append({"id": "col-x", "title": "Archive", "cardIds": []})
    save(signed_in, board_id, board, 2)

    del board["cards"]["card-a"]
    done["cardIds"].clear()
    board["columns"].pop()
    save(signed_in, board_id, board, 3)

    register("alice")
    signed_in.put(f"/api/boards/{board_id}/members/alice", json={"role": "viewer"})
    signed_in.patch(f"/api/boards/{board_id}", json={"name": "Launch plan"})

    activity = signed_in.get(f"/api/boards/{board_id}/activity").json()
    assert all(entry["actor"] == "user" for entry in activity)
    # Newest first.
    assert [entry["message"] for entry in reversed(activity)] == [
        "Created the board",
        'Renamed the column "In progress" to "Doing"',
        'Added "Write the brief" to "To do"',
        'Added the column "Archive"',
        'Moved "Write the brief" from "To do" to "Done"',
        'Updated "Write the brief"',
        'Deleted the column "Archive"',
        'Deleted "Write the brief"',
        "Shared the board with alice as viewer",
        'Renamed the board to "Launch plan"',
    ]


def test_reordering_columns_is_logged(signed_in):
    detail = new_board(signed_in)
    detail["board"]["columns"].reverse()
    save(signed_in, detail["id"], detail["board"], 1)
    activity = signed_in.get(f"/api/boards/{detail['id']}/activity").json()
    assert activity[0]["message"] == "Reordered the columns"
