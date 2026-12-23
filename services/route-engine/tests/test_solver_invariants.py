"""Property-style checks that every solver stage must satisfy on every fixture set."""

from collections.abc import Callable
from datetime import UTC, datetime

import pytest

from app.fallback import greedy_solve
from app.schemas import OptimizeRequest, OptimizeResponse
from app.solver import haversine_km, solve
from tests import fixtures
from tests.helpers import DEPART, DEPOT_LAT, DEPOT_LNG, StopDict, make_request, pt

Solver = Callable[[OptimizeRequest], OptimizeResponse]


def _ortools(req: OptimizeRequest) -> OptimizeResponse:
    return solve(req, time_limit_s=1)


SOLVERS: dict[str, Solver] = {"ortools": _ortools, "greedy": greedy_solve}

CASES: dict[str, Callable[[], list[StopDict]]] = {
    "line": fixtures.line_stops,
    "cluster": fixtures.cluster_stops,
    "windowed": fixtures.windowed_stops,
    "overweight": fixtures.overweight_stops,
    "priority": fixtures.priority_stops,
}


@pytest.mark.parametrize("solver_name", SOLVERS)
@pytest.mark.parametrize("case", CASES)
def test_invariants(solver_name: str, case: str) -> None:
    stops = CASES[case]()
    req = make_request(stops, departAt=DEPART)
    res = SOLVERS[solver_name](req)
    by_id = {s.id: s for s in req.stops}

    served = [r.delivery_id for r in res.route]
    # every stop is either served once or reported unassigned, never both or neither
    assert len(served) == len(set(served))
    assert set(served).isdisjoint(res.unassigned)
    assert set(served) | set(res.unassigned) == set(by_id)
    # sequence numbers are 1..n in order
    assert [r.sequence for r in res.route] == list(range(1, len(served) + 1))
    # capacity is respected
    assert sum(by_id[i].weight_kg for i in served) <= req.vehicle.capacity_kg
    # ETAs never go backwards and land inside each stop's window
    etas = [r.eta for r in res.route]
    assert all(e is not None for e in etas)
    assert etas == sorted(etas)  # type: ignore[type-var]
    for r in res.route:
        w = by_id[r.delivery_id].time_window
        if w and r.eta:
            assert w.start <= r.eta <= w.end
    assert res.cost.distance_km >= 0


@pytest.mark.parametrize("solver_name", SOLVERS)
def test_expected_outcomes(solver_name: str) -> None:
    solver = SOLVERS[solver_name]
    line = solver(make_request(fixtures.line_stops()))
    assert [r.delivery_id for r in line.route] == ["L1", "L2", "L3", "L4"]

    windowed = solver(make_request(fixtures.windowed_stops(), departAt=DEPART))
    if solver_name == "ortools":
        assert [r.delivery_id for r in windowed.route] == ["am", "noon", "pm"]
    else:
        # Nearest-first walks to "pm" and waits for it, so the earlier windows expire.
        # That is the known weakness of the heuristic; OR-Tools serves all three.
        assert [r.delivery_id for r in windowed.route] == ["pm"]
        assert sorted(windowed.unassigned) == ["am", "noon"]

    heavy = solver(make_request(fixtures.overweight_stops()))
    assert len(heavy.unassigned) >= 1
    assert len(heavy.route) >= 2


def test_ortools_prefers_high_priority_when_dropping() -> None:
    res = solve(make_request(fixtures.priority_stops()), time_limit_s=1)
    assert [r.delivery_id for r in res.route] == ["high"]
    assert res.unassigned == ["low"]


def test_ortools_is_no_worse_than_greedy_on_distance() -> None:
    req = make_request(fixtures.cluster_stops(30))
    assert solve(req, time_limit_s=2).cost.distance_km <= greedy_solve(req).cost.distance_km


def test_ortools_deterministic_for_same_input() -> None:
    req = make_request(fixtures.line_stops(), departAt=DEPART)
    a, b = solve(req, time_limit_s=1), solve(req, time_limit_s=1)
    assert [r.delivery_id for r in a.route] == [r.delivery_id for r in b.route]


def test_naive_depart_is_treated_as_utc() -> None:
    req = make_request(fixtures.line_stops(), departAt="2026-01-01T08:00:00")
    res = solve(req, time_limit_s=1)
    first = res.route[0].eta
    assert first is not None and first >= datetime(2026, 1, 1, 8, tzinfo=UTC)


def test_cost_distance_matches_route_geometry() -> None:
    req = make_request([{"id": "a", "location": pt(DEPOT_LNG + 0.1)}])
    res = solve(req, time_limit_s=1)
    expected = 2 * haversine_km(req.vehicle.start_location, req.stops[0].location)
    assert res.cost.distance_km == pytest.approx(expected, abs=0.01)


@pytest.mark.parametrize("solver_name", SOLVERS)
def test_100_stops_within_budget(solver_name: str) -> None:
    import time

    req = make_request(fixtures.large_stops(100))
    start = time.perf_counter()
    res = solve(req) if solver_name == "ortools" else greedy_solve(req)
    assert time.perf_counter() - start < 10
    assert len(res.route) == 100


class TestHaversine:
    def test_zero_distance(self) -> None:
        p = make_request([{"id": "a", "location": pt(DEPOT_LNG)}]).stops[0].location
        assert haversine_km(p, p) == 0

    def test_known_distance(self) -> None:
        # One degree of latitude is ~111.2 km.
        a = make_request([{"id": "a", "location": pt(0, 0)}]).stops[0].location
        b = make_request([{"id": "a", "location": pt(0, 1)}]).stops[0].location
        assert haversine_km(a, b) == pytest.approx(111.19, abs=0.1)

    def test_symmetric(self) -> None:
        a = make_request([{"id": "a", "location": pt(10, 20)}]).stops[0].location
        b = make_request([{"id": "a", "location": pt(30, 40)}]).stops[0].location
        assert haversine_km(a, b) == pytest.approx(haversine_km(b, a))


def test_depot_constant_used() -> None:
    assert DEPOT_LAT == pytest.approx(28.6139)
