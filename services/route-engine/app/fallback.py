"""Fallback chain: OR-Tools -> greedy nearest-neighbour -> last known good route."""

import logging
import math
import threading
from datetime import timedelta

from app.schemas import OptimizeRequest, OptimizeResponse, RouteCost, RouteStop
from app.solver import (
    AVG_SPEED_KMH,
    SolverError,
    _utc,
    haversine_km,
    resolve_departure,
    solve,
)

log = logging.getLogger(__name__)


def greedy_solve(req: OptimizeRequest) -> OptimizeResponse:
    """Nearest-neighbour heuristic honouring capacity and time windows.

    Waits at a stop until its window opens; stops that no longer fit (window closed,
    over remaining capacity) are dropped into `unassigned`.
    """
    depart = resolve_departure(req)
    depot = req.vehicle.start_location
    pos = depot
    clock = 0.0  # minutes since departure
    load_left = req.vehicle.capacity_kg
    total_km = 0.0
    remaining = list(req.stops)
    route: list[RouteStop] = []
    unassigned: list[str] = []

    while remaining:
        best = None
        best_km = math.inf
        for stop in list(remaining):
            km = haversine_km(pos, stop.location)
            arrive = clock + km / AVG_SPEED_KMH * 60
            start = arrive
            if stop.time_window:
                lo = (_utc(stop.time_window.start) - depart).total_seconds() / 60
                hi = (_utc(stop.time_window.end) - depart).total_seconds() / 60
                if arrive > hi:  # clock only moves forward, so it can never be served
                    remaining.remove(stop)
                    unassigned.append(stop.id)
                    continue
                start = max(arrive, lo)
            if stop.weight_kg > load_left:
                remaining.remove(stop)
                unassigned.append(stop.id)
                continue
            if km < best_km:
                best, best_km = stop, km
        if best is None:
            break
        remaining.remove(best)
        arrive = clock + best_km / AVG_SPEED_KMH * 60
        start = arrive
        if best.time_window:
            start = max(arrive, (_utc(best.time_window.start) - depart).total_seconds() / 60)
        route.append(
            RouteStop(
                delivery_id=best.id,
                sequence=len(route) + 1,
                eta=depart + timedelta(minutes=round(start)),
            )
        )
        total_km += best_km
        clock = start + best.service_minutes
        load_left -= best.weight_kg
        pos = best.location

    back_km = haversine_km(pos, depot) if route else 0.0
    total_km += back_km
    clock += back_km / AVG_SPEED_KMH * 60
    return OptimizeResponse(
        route=route,
        cost=RouteCost(distance_km=round(total_km, 2), duration_minutes=round(clock)),
        solver="greedy",
        unassigned=unassigned,
    )


class LastKnownGoodStore:
    """In-memory, per-vehicle store of the last successful OR-Tools result.

    Process-local: it is lost on restart and not shared between replicas.
    """

    def __init__(self) -> None:
        self._data: dict[str, OptimizeResponse] = {}
        self._lock = threading.Lock()

    def save(self, key: str, result: OptimizeResponse) -> None:
        with self._lock:
            self._data[key] = result.model_copy(deep=True)

    def get(self, key: str) -> OptimizeResponse | None:
        with self._lock:
            saved = self._data.get(key)
            return saved.model_copy(deep=True) if saved else None

    def clear(self) -> None:
        with self._lock:
            self._data.clear()


store = LastKnownGoodStore()


def _from_last_known_good(req: OptimizeRequest) -> OptimizeResponse | None:
    """Replay the saved order for stops still requested; new/removed stops are not served."""
    saved = store.get(req.vehicle.id)
    if saved is None:
        return None
    wanted = {s.id for s in req.stops}
    kept = [r for r in saved.route if r.delivery_id in wanted]
    if not kept:
        return None
    for i, stop in enumerate(kept, start=1):
        stop.sequence = i
    served = {r.delivery_id for r in kept}
    return OptimizeResponse(
        route=kept,
        cost=saved.cost,
        solver="last_known_good",
        unassigned=[s.id for s in req.stops if s.id not in served],
    )


def solve_with_fallback(req: OptimizeRequest) -> OptimizeResponse:
    """Try each stage in turn; raise SolverError only if all of them fail."""
    try:
        result = solve(req)
        if result.route:
            store.save(req.vehicle.id, result)
        return result
    except Exception:  # noqa: BLE001 - any solver failure should fall through
        log.warning("OR-Tools failed, falling back to greedy", exc_info=True)

    try:
        return greedy_solve(req)
    except Exception:  # noqa: BLE001
        log.warning("Greedy failed, falling back to last known good", exc_info=True)

    result_lkg = _from_last_known_good(req)
    if result_lkg is None:
        raise SolverError("All solvers failed and no last known good route is available")
    return result_lkg
