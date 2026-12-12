from fastapi.testclient import TestClient

from app.main import create_app


def test_me_requires_a_session(client):
    assert client.get("/api/me").status_code == 401


def test_login_with_valid_credentials(client):
    response = client.post("/api/login", json={"username": "user", "password": "password"})
    assert response.status_code == 204
    assert "httponly" in response.headers["set-cookie"].lower()
    assert client.get("/api/me").json() == {"username": "user"}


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
    assert restarted.get("/api/me").json() == {"username": "user"}
