import random
import time
from typing import Any

from fastapi.testclient import TestClient

from app.schemas import OptimizeRequest
from app.solver import solve
from main import app

DEPOT = {"type": "Point", "coordinates": [77.2090, 28.6139]}
VEHICLE = {"id": "v1", "capacityKg": 1000, "startLocation": DEPOT}


def pt(lng: float, lat: float) -> dict[str, Any]:
    return {"type": "Point", "coordinates": [lng, lat]}


def make(stops: list[dict[str, Any]], **kw: Any) -> OptimizeRequest:
    return OptimizeRequest.model_validate({"stops": stops, "vehicle": VEHICLE, **kw})


def test_orders_stops_along_a_line() -> None:
    # Stops east of depot given in scrambled order; shortest tour visits them by distance.
    stops = [{"id": str(i), "location": pt(77.21 + i * 0.02, 28.6139)} for i in (3, 1, 4, 2)]
    res = solve(make(stops), time_limit_s=1)
    assert [r.delivery_id for r in res.route] == ["1", "2", "3", "4"]
    assert [r.sequence for r in res.route] == [1, 2, 3, 4]
    assert res.unassigned == []
    assert res.solver == "ortools"


def test_time_windows_force_order() -> None:
    far = {"id": "far", "location": pt(77.30, 28.6139),
           "timeWindow": {"start": "2026-01-01T08:00:00Z", "end": "2026-01-01T09:00:00Z"}}
    near = {"id": "near", "location": pt(77.22, 28.6139),
            "timeWindow": {"start": "2026-01-01T11:00:00Z", "end": "2026-01-01T12:00:00Z"}}
    res = solve(make([near, far], departAt="2026-01-01T08:00:00Z"), time_limit_s=1)
    assert [r.delivery_id for r in res.route] == ["far", "near"]
    assert all(r.eta is not None for r in res.route)


def test_over_capacity_stop_is_unassigned() -> None:
    stops = [
        {"id": "ok", "location": pt(77.22, 28.61), "weightKg": 400},
        {"id": "heavy", "location": pt(77.23, 28.61), "weightKg": 5000},
    ]
    res = solve(make(stops), time_limit_s=1)
    assert res.unassigned == ["heavy"]
    assert [r.delivery_id for r in res.route] == ["ok"]


def test_expired_window_is_unassigned() -> None:
    stops = [{"id": "late", "location": pt(77.22, 28.61),
              "timeWindow": {"start": "2026-01-01T06:00:00Z", "end": "2026-01-01T07:00:00Z"}}]
    res = solve(make(stops, departAt="2026-01-01T08:00:00Z"), time_limit_s=1)
    assert res.unassigned == ["late"]


def test_100_stops_under_10_seconds() -> None:
    rng = random.Random(42)
    stops = [
        {
            "id": f"s{i}",
            "location": pt(77.2 + rng.uniform(-0.1, 0.1), 28.6 + rng.uniform(-0.1, 0.1)),
            "serviceMinutes": 5,
            "weightKg": 5,
        }
        for i in range(100)
    ]
    start = time.perf_counter()
    res = solve(make(stops))
    elapsed = time.perf_counter() - start
    assert elapsed < 10
    assert len(res.route) == 100


def test_optimize_endpoint() -> None:
    body = {"stops": [{"id": "a", "location": pt(77.22, 28.61)}], "vehicle": VEHICLE}
    res = TestClient(app).post("/optimize", json=body)
    assert res.status_code == 200
    assert res.json()["route"][0]["deliveryId"] == "a"
