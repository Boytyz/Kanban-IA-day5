def test_health(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_static_site_is_served_at_root(client):
    response = client.get("/")
    assert response.status_code == 200
    assert "<h1>hello</h1>" in response.text


def test_unknown_api_route_is_not_found(client):
    assert client.get("/api/nope").status_code == 404
