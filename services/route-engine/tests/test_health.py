from fastapi.testclient import TestClient

from main import app

client = TestClient(app)


def test_health_ok() -> None:
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok", "service": "route-engine", "version": "0.1.0"}
