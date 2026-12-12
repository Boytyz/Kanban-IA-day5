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


@pytest.fixture
def client(app_env):
    return TestClient(create_app())


@pytest.fixture
def signed_in(client):
    response = client.post("/api/login", json={"username": "user", "password": "password"})
    assert response.status_code == 204
    return client
