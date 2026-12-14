from fastapi.testclient import TestClient

from app.main import create_app

DEMO = {"username": "user", "displayName": "user", "role": "admin"}


def test_me_requires_a_session(client):
    assert client.get("/api/me").status_code == 401


def test_login_with_valid_credentials(client):
    response = client.post("/api/login", json={"username": "user", "password": "password"})
    assert response.status_code == 204
    assert "httponly" in response.headers["set-cookie"].lower()
    assert client.get("/api/me").json() == DEMO


def test_username_is_not_case_sensitive(client):
    response = client.post("/api/login", json={"username": " User ", "password": "password"})
    assert response.status_code == 204


def test_login_with_wrong_password(client):
    response = client.post("/api/login", json={"username": "user", "password": "nope"})
    assert response.status_code == 401
    assert client.get("/api/me").status_code == 401


def test_login_with_unknown_user(client):
    response = client.post("/api/login", json={"username": "admin", "password": "password"})
    assert response.status_code == 401


def test_logout_ends_the_session(signed_in):
    token = signed_in.cookies["session"]
    assert signed_in.post("/api/logout").status_code == 204
    assert signed_in.get("/api/me").status_code == 401

    # The old token is no longer valid, even if a client kept it.
    signed_in.cookies.set("session", token)
    assert signed_in.get("/api/me").status_code == 401


def test_made_up_session_token_is_rejected(client):
    client.cookies.set("session", "not-a-real-token")
    assert client.get("/api/me").status_code == 401


def test_session_survives_an_app_restart(signed_in):
    restarted = TestClient(create_app())
    restarted.cookies.set("session", signed_in.cookies["session"])
    assert restarted.get("/api/me").json() == DEMO


# --- Creating an account ---------------------------------------------------


def test_registering_signs_in_and_gives_a_welcome_board(client):
    response = client.post(
        "/api/register",
        json={"username": "Alice", "password": "secret-password", "displayName": "Alice Martin"},
    )
    assert response.status_code == 204
    assert client.get("/api/me").json() == {
        "username": "alice",
        "displayName": "Alice Martin",
        "role": "member",
    }
    assert [board["name"] for board in client.get("/api/boards").json()] == ["Welcome board"]


def test_display_name_defaults_to_the_username(register):
    assert register("bob").get("/api/me").json()["displayName"] == "bob"


def test_registered_user_can_sign_in_again(register, client):
    register("alice", "secret-password")
    fresh = TestClient(client.app)
    assert fresh.post(
        "/api/login", json={"username": "alice", "password": "secret-password"}
    ).status_code == 204
    assert fresh.post(
        "/api/login", json={"username": "alice", "password": "password"}
    ).status_code == 401


def test_username_must_be_free(register, client):
    register("alice")
    response = client.post(
        "/api/register", json={"username": "ALICE", "password": "another-password"}
    )
    assert response.status_code == 409
    assert "taken" in response.json()["detail"]


def test_registration_rules(client):
    def status(username, password):
        return client.post(
            "/api/register", json={"username": username, "password": password}
        ).status_code

    assert status("al", "secret-password") == 422  # too short
    assert status("alice smith", "secret-password") == 422  # no spaces
    assert status("alice", "short") == 422  # password under 8 characters


def test_password_is_not_stored_in_clear(register, client):
    import os
    import sqlite3

    register("alice", "secret-password")
    with sqlite3.connect(os.environ["DB_PATH"]) as conn:
        hashes = [row[0] for row in conn.execute("SELECT password_hash FROM users")]
    assert len(hashes) == 2
    # Each row holds "salt$hash" in hex, and the two salts differ.
    assert all(len(stored) == 32 + 1 + 128 for stored in hashes)
    assert hashes[0][:32] != hashes[1][:32]


# --- The user's own account ------------------------------------------------


def test_changing_the_display_name(signed_in):
    assert signed_in.patch("/api/me", json={"displayName": "Gus"}).status_code == 204
    assert signed_in.get("/api/me").json()["displayName"] == "Gus"
    assert signed_in.patch("/api/me", json={"displayName": "  "}).status_code == 422


def test_changing_the_password(register, client):
    alice = register("alice", "secret-password")
    elsewhere = TestClient(client.app)
    elsewhere.post("/api/login", json={"username": "alice", "password": "secret-password"})

    response = alice.put(
        "/api/me/password",
        json={"currentPassword": "secret-password", "newPassword": "a-better-password"},
    )
    assert response.status_code == 204
    # This browser stays signed in; every other session is closed.
    assert alice.get("/api/me").status_code == 200
    assert elsewhere.get("/api/me").status_code == 401
    assert elsewhere.post(
        "/api/login", json={"username": "alice", "password": "secret-password"}
    ).status_code == 401
    assert elsewhere.post(
        "/api/login", json={"username": "alice", "password": "a-better-password"}
    ).status_code == 204


def test_changing_the_password_needs_the_current_one(signed_in):
    response = signed_in.put(
        "/api/me/password", json={"currentPassword": "wrong", "newPassword": "a-better-password"}
    )
    assert response.status_code == 400
    assert signed_in.post("/api/logout").status_code == 204
    assert signed_in.post(
        "/api/login", json={"username": "user", "password": "password"}
    ).status_code == 204


def test_deleting_my_account(register, signed_in):
    alice = register("alice")
    assert alice.delete("/api/me").status_code == 204
    assert alice.get("/api/me").status_code == 401
    assert [user["username"] for user in signed_in.get("/api/users").json()] == ["user"]


def test_the_last_administrator_cannot_delete_their_account(signed_in):
    response = signed_in.delete("/api/me")
    assert response.status_code == 409
    assert signed_in.get("/api/me").status_code == 200


# --- Administration --------------------------------------------------------


def test_only_administrators_manage_users(register):
    alice = register("alice")
    assert alice.get("/api/users").status_code == 403
    assert alice.patch("/api/users/user", json={"role": "member"}).status_code == 403
    assert alice.delete("/api/users/user").status_code == 403


def test_administrator_lists_users(register, signed_in):
    register("alice")
    users = signed_in.get("/api/users").json()
    assert [(user["username"], user["role"], user["boardCount"]) for user in users] == [
        ("user", "admin", 1),
        ("alice", "member", 1),
    ]


def test_administrator_changes_a_role(register, signed_in):
    alice = register("alice")
    assert signed_in.patch("/api/users/alice", json={"role": "admin"}).status_code == 204
    assert alice.get("/api/users").status_code == 200

    # With two administrators, one can step down, but not the last one.
    assert alice.patch("/api/users/user", json={"role": "member"}).status_code == 204
    assert alice.patch("/api/users/alice", json={"role": "member"}).status_code == 409


def test_administrator_resets_a_password(register, signed_in):
    alice = register("alice", "secret-password")
    assert signed_in.patch(
        "/api/users/alice", json={"password": "reset-by-admin"}
    ).status_code == 204
    assert alice.get("/api/me").status_code == 401
    assert alice.post(
        "/api/login", json={"username": "alice", "password": "reset-by-admin"}
    ).status_code == 204


def test_administrator_deletes_a_user_and_their_boards(register, signed_in):
    alice = register("alice")
    assert signed_in.delete("/api/users/alice").status_code == 204
    assert alice.get("/api/me").status_code == 401
    assert len(signed_in.get("/api/users").json()) == 1
    assert signed_in.delete("/api/users/alice").status_code == 404
