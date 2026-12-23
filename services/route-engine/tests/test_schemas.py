import pytest
from pydantic import ValidationError

from app.schemas import OptimizeRequest

POINT = {"type": "Point", "coordinates": [77.2, 28.6]}
VEHICLE = {"id": "v1", "capacityKg": 500, "startLocation": POINT}


def test_valid_request_accepts_camel_case() -> None:
    req = OptimizeRequest.model_validate(
        {"stops": [{"id": "a", "location": POINT, "serviceMinutes": 3}], "vehicle": VEHICLE}
    )
    assert req.stops[0].service_minutes == 3


def test_duplicate_stop_ids_rejected() -> None:
    stop = {"id": "a", "location": POINT}
    with pytest.raises(ValidationError):
        OptimizeRequest.model_validate({"stops": [stop, stop], "vehicle": VEHICLE})


def test_bad_time_window_rejected() -> None:
    stop = {
        "id": "a",
        "location": POINT,
        "timeWindow": {"start": "2026-01-02T10:00:00Z", "end": "2026-01-02T09:00:00Z"},
    }
    with pytest.raises(ValidationError):
        OptimizeRequest.model_validate({"stops": [stop], "vehicle": VEHICLE})


def test_out_of_range_latitude_rejected() -> None:
    bad = {"type": "Point", "coordinates": [0, 95]}
    with pytest.raises(ValidationError):
        OptimizeRequest.model_validate(
            {"stops": [{"id": "a", "location": bad}], "vehicle": VEHICLE}
        )
