"""OR-Tools VRPTW solver: one vehicle, capacity + time windows, optional stop dropping.

Distances are great-circle (haversine) at a constant average speed; real road/traffic
times are a later enhancement. Stops that cannot be served are dropped with a penalty
(higher for high-priority stops) and reported in `unassigned` instead of failing.
"""

import math
from datetime import UTC, datetime, timedelta

from ortools.constraint_solver import pywrapcp, routing_enums_pb2

from app.schemas import GeoPoint, OptimizeRequest, OptimizeResponse, RouteCost, RouteStop

EARTH_RADIUS_KM = 6371.0088
AVG_SPEED_KMH = 40.0
DEFAULT_TIME_LIMIT_S = 5  # well under the 10s NFR for 100 stops
MIN_HORIZON_MIN = 7 * 24 * 60
PRIORITY_PENALTY = {"low": 10_000, "normal": 50_000, "high": 200_000}


class SolverError(Exception):
    """No usable solution was found (e.g. solver timed out without a first solution)."""


def haversine_km(a: GeoPoint, b: GeoPoint) -> float:
    lon1, lat1 = map(math.radians, a.coordinates)
    lon2, lat2 = map(math.radians, b.coordinates)
    h = (
        math.sin((lat2 - lat1) / 2) ** 2
        + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    )
    return 2 * EARTH_RADIUS_KM * math.asin(math.sqrt(h))


def _utc(dt: datetime) -> datetime:
    return dt.replace(tzinfo=UTC) if dt.tzinfo is None else dt.astimezone(UTC)


def resolve_departure(req: OptimizeRequest) -> datetime:
    """Explicit `depart_at`, else the earliest window start, else now (UTC)."""
    if req.depart_at:
        return _utc(req.depart_at)
    windows = [s.time_window for s in req.stops if s.time_window]
    if windows:
        return min(_utc(w.start) for w in windows)
    return datetime.now(UTC).replace(second=0, microsecond=0)


def solve(req: OptimizeRequest, time_limit_s: int = DEFAULT_TIME_LIMIT_S) -> OptimizeResponse:
    stops = req.stops
    n = len(stops)
    points = [req.vehicle.start_location] + [s.location for s in stops]  # node 0 = depot

    depart = resolve_departure(req)

    def minutes(dt: datetime) -> int:
        return math.floor((_utc(dt) - depart).total_seconds() / 60)

    dist_km = [[haversine_km(a, b) for b in points] for a in points]
    travel = [[round(d / AVG_SPEED_KMH * 60) for d in row] for row in dist_km]
    service = [0] + [s.service_minutes for s in stops]

    horizon = MIN_HORIZON_MIN
    bounds: list[tuple[int, int]] = [(0, horizon)]
    for s in stops:
        lo, hi = 0, horizon
        if s.time_window:
            lo = max(0, minutes(s.time_window.start))
            hi = min(horizon, minutes(s.time_window.end))
        bounds.append((lo, hi))

    manager = pywrapcp.RoutingIndexManager(n + 1, 1, 0)
    routing = pywrapcp.RoutingModel(manager)

    def time_cb(i: int, j: int) -> int:
        a, b = manager.IndexToNode(i), manager.IndexToNode(j)
        return int(travel[a][b] + service[a])

    def dist_cb(i: int, j: int) -> int:
        return int(round(dist_km[manager.IndexToNode(i)][manager.IndexToNode(j)] * 1000))  # metres

    time_idx = routing.RegisterTransitCallback(time_cb)
    dist_idx = routing.RegisterTransitCallback(dist_cb)
    routing.SetArcCostEvaluatorOfAllVehicles(dist_idx)

    routing.AddDimension(time_idx, horizon, horizon * 2, False, "Time")
    time_dim = routing.GetDimensionOrDie("Time")
    for node, (lo, hi) in enumerate(bounds):
        if node == 0:
            continue
        if lo > hi:  # window already over before departure
            routing.solver().Add(routing.ActiveVar(manager.NodeToIndex(node)) == 0)
            continue
        time_dim.CumulVar(manager.NodeToIndex(node)).SetRange(lo, hi)
    time_dim.CumulVar(routing.Start(0)).SetRange(0, 0)

    demand = [0] + [round(s.weight_kg) for s in stops]
    cap_idx = routing.RegisterUnaryTransitCallback(lambda i: int(demand[manager.IndexToNode(i)]))
    capacity = round(req.vehicle.capacity_kg)
    routing.AddDimensionWithVehicleCapacity(cap_idx, 0, [capacity], True, "Cap")

    for node in range(1, n + 1):
        penalty = PRIORITY_PENALTY[stops[node - 1].priority]
        routing.AddDisjunction([manager.NodeToIndex(node)], penalty)

    params = pywrapcp.DefaultRoutingSearchParameters()
    params.first_solution_strategy = routing_enums_pb2.FirstSolutionStrategy.PATH_CHEAPEST_ARC
    params.local_search_metaheuristic = (
        routing_enums_pb2.LocalSearchMetaheuristic.GUIDED_LOCAL_SEARCH
    )
    params.time_limit.seconds = time_limit_s

    solution = routing.SolveWithParameters(params)
    if solution is None:
        raise SolverError("OR-Tools found no feasible solution within the time limit")

    route: list[RouteStop] = []
    total_km = 0.0
    index = routing.Start(0)
    prev_node = 0
    seq = 0
    while not routing.IsEnd(index):
        node = manager.IndexToNode(index)
        if node != 0:
            seq += 1
            arrive = solution.Min(time_dim.CumulVar(index))
            route.append(
                RouteStop(
                    delivery_id=stops[node - 1].id,
                    sequence=seq,
                    eta=depart + timedelta(minutes=arrive),
                )
            )
        total_km += dist_km[prev_node][node]
        prev_node = node
        index = solution.Value(routing.NextVar(index))
    total_km += dist_km[prev_node][0]
    duration = solution.Min(time_dim.CumulVar(index))

    served = {r.delivery_id for r in route}
    return OptimizeResponse(
        route=route,
        cost=RouteCost(distance_km=round(total_km, 2), duration_minutes=duration),
        solver="ortools",
        unassigned=[s.id for s in stops if s.id not in served],
    )
