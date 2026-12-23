from typing import Any

import pytest

from app import fallback
from app.fallback import greedy_solve, solve_with_fallback
from app.schemas import OptimizeRequest
from app.solver import SolverError

DEPOT = {"type": "Point", "coordinates": [77.2090, 28.6139]}
VEHICLE = {"id": "v1", "capacityKg": 1000, "startLocation": DEPOT}


def pt(lng: float, lat: float = 28.6139) -> dict[str, Any]:
    return {"type": "Point", "coordinates": [lng, lat]}


def make(stops: list[dict[str, Any]], **kw: Any) -> OptimizeRequest:
    return OptimizeRequest.model_validate({"stops": stops, "vehicle": VEHICLE, **kw})


@pytest.fixture(autouse=True)
def _clean_store() -> None:
    fallback.store.clear()


def boom(*_: Any, **__: Any) -> Any:
    raise SolverError("forced failure")


def test_greedy_visits_nearest_first() -> None:
    stops = [{"id": str(i), "location": pt(77.21 + i * 0.02)} for i in (3, 1, 2)]
    res = greedy_solve(make(stops))
    assert [r.delivery_id for r in res.route] == ["1", "2", "3"]
    assert res.solver == "greedy"
    assert res.cost.distance_km > 0


def test_greedy_respects_capacity_and_expired_windows() -> None:
    stops: list[dict[str, Any]] = [
        {"id": "ok", "location": pt(77.22), "weightKg": 400},
        {"id": "heavy", "location": pt(77.23), "weightKg": 5000},
        {
            "id": "late",
            "location": pt(77.24),
            "timeWindow": {"start": "2026-01-01T06:00:00Z", "end": "2026-01-01T07:00:00Z"},
        },
    ]
    res = greedy_solve(make(stops, departAt="2026-01-01T08:00:00Z"))
    assert [r.delivery_id for r in res.route] == ["ok"]
    assert sorted(res.unassigned) == ["heavy", "late"]


def test_greedy_waits_for_window_to_open() -> None:
    stop = {
        "id": "a",
        "location": pt(77.22),
        "timeWindow": {"start": "2026-01-01T10:00:00Z", "end": "2026-01-01T11:00:00Z"},
    }
    res = greedy_solve(make([stop], departAt="2026-01-01T08:00:00Z"))
    assert res.route[0].eta is not None
    assert res.route[0].eta.hour == 10


def test_uses_ortools_when_healthy() -> None:
    res = solve_with_fallback(make([{"id": "a", "location": pt(77.22)}]))
    assert res.solver == "ortools"


def test_falls_back_to_greedy_when_ortools_fails(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(fallback, "solve", boom)
    res = solve_with_fallback(make([{"id": "a", "location": pt(77.22)}]))
    assert res.solver == "greedy"


def test_falls_back_to_last_known_good(monkeypatch: pytest.MonkeyPatch) -> None:
    stops = [{"id": "a", "location": pt(77.22)}, {"id": "b", "location": pt(77.24)}]
    first = solve_with_fallback(make(stops))
    assert first.solver == "ortools"

    monkeypatch.setattr(fallback, "solve", boom)
    monkeypatch.setattr(fallback, "greedy_solve", boom)
    new_stops = [*stops, {"id": "c", "location": pt(77.26)}]
    res = solve_with_fallback(make(new_stops))
    assert res.solver == "last_known_good"
    assert [r.delivery_id for r in res.route] == [r.delivery_id for r in first.route]
    assert res.unassigned == ["c"]


def test_raises_when_everything_fails(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(fallback, "solve", boom)
    monkeypatch.setattr(fallback, "greedy_solve", boom)
    with pytest.raises(SolverError):
        solve_with_fallback(make([{"id": "a", "location": pt(77.22)}]))
