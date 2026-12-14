import pytest
from fastapi.testclient import TestClient

from app.main import create_app


@pytest.fixture
def app_env(tmp_path, monkeypatch):
    """Point the app at a temporary database and static directory."""
    static_dir = tmp_path / "static"
    static_dir.mkdir()
    (static_dir / "index.html").write_text("<h1>hello</h1>")
    monkeypatch.setenv("DB_PATH", str(tmp_path / "data" / "pm.db"))
    monkeypatch.setenv("STATIC_DIR", str(static_dir))
    monkeypatch.delenv("OPENROUTER_API_KEY", raising=False)
    monkeypatch.setattr("app.security.SCRYPT_N", 2**4)


@pytest.fixture
def client(app_env):
    return TestClient(create_app())


@pytest.fixture
def signed_in(client):
    """The demo account, which is an administrator."""
    response = client.post("/api/login", json={"username": "user", "password": "password"})
    assert response.status_code == 204
    return client


@pytest.fixture
def register(signed_in):
    """Create an account and return a client signed in to it."""

    def register(username: str, password: str = "secret-password") -> TestClient:
        other = TestClient(signed_in.app)
        response = other.post("/api/register", json={"username": username, "password": password})
        assert response.status_code == 204
        return other

    return register


@pytest.fixture
def board_id(signed_in):
    """The id of the demo account's welcome board."""
    return signed_in.get("/api/boards").json()[0]["id"]
