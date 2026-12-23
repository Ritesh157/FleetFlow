"""Shared builders for solver tests."""

from typing import Any

from app.schemas import OptimizeRequest

DEPOT_LNG, DEPOT_LAT = 77.2090, 28.6139
DEPOT = {"type": "Point", "coordinates": [DEPOT_LNG, DEPOT_LAT]}
DEFAULT_VEHICLE = {"id": "v1", "capacityKg": 1000, "startLocation": DEPOT}
DEPART = "2026-01-01T08:00:00Z"

StopDict = dict[str, Any]


def pt(lng: float, lat: float = DEPOT_LAT) -> dict[str, Any]:
    return {"type": "Point", "coordinates": [lng, lat]}


def window(start: str, end: str) -> dict[str, str]:
    return {"start": start, "end": end}


def make_request(
    stops: list[StopDict], vehicle: dict[str, Any] | None = None, **extra: Any
) -> OptimizeRequest:
    return OptimizeRequest.model_validate(
        {"stops": stops, "vehicle": vehicle or DEFAULT_VEHICLE, **extra}
    )
