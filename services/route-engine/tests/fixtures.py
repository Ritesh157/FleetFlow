"""Deterministic stop sets. Each builder returns plain dicts ready for `make_request`."""

import random

from tests.helpers import DEPOT_LAT, DEPOT_LNG, StopDict, pt, window


def line_stops() -> list[StopDict]:
    """Four stops due east of the depot, deliberately out of order."""
    return [{"id": f"L{i}", "location": pt(DEPOT_LNG + i * 0.02)} for i in (3, 1, 4, 2)]


def cluster_stops(n: int = 20, seed: int = 1) -> list[StopDict]:
    """Stops scattered in a ~10 km box around the depot, light parcels."""
    rng = random.Random(seed)
    return [
        {
            "id": f"C{i}",
            "location": pt(
                DEPOT_LNG + rng.uniform(-0.05, 0.05), DEPOT_LAT + rng.uniform(-0.05, 0.05)
            ),
            "serviceMinutes": 4,
            "weightKg": 10,
        }
        for i in range(n)
    ]


def windowed_stops() -> list[StopDict]:
    """Morning and afternoon windows that dictate the visiting order (depart 08:00Z)."""
    return [
        {
            "id": "pm",
            "location": pt(DEPOT_LNG + 0.02),
            "timeWindow": window("2026-01-01T12:00:00Z", "2026-01-01T13:00:00Z"),
        },
        {
            "id": "am",
            "location": pt(DEPOT_LNG + 0.10),
            "timeWindow": window("2026-01-01T08:00:00Z", "2026-01-01T09:30:00Z"),
        },
        {
            "id": "noon",
            "location": pt(DEPOT_LNG + 0.05),
            "timeWindow": window("2026-01-01T10:30:00Z", "2026-01-01T11:30:00Z"),
        },
    ]


def overweight_stops() -> list[StopDict]:
    """Total weight 1,300 kg against a 1,000 kg vehicle: something must be dropped."""
    return [
        {"id": f"W{i}", "location": pt(DEPOT_LNG + 0.01 * (i + 1)), "weightKg": 325}
        for i in range(4)
    ]


def priority_stops() -> list[StopDict]:
    """Capacity for only one of the two 600 kg stops; the high-priority one must win."""
    return [
        {"id": "low", "location": pt(DEPOT_LNG + 0.01), "weightKg": 600, "priority": "low"},
        {"id": "high", "location": pt(DEPOT_LNG + 0.02), "weightKg": 600, "priority": "high"},
    ]


def large_stops(n: int = 100, seed: int = 42) -> list[StopDict]:
    """Performance fixture: `n` random stops across a ~20 km box."""
    return [{**s, "id": f"P{i}"} for i, s in enumerate(cluster_stops(n, seed))]
