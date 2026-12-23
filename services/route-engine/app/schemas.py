"""Request/response models. Mirrors `packages/shared/src/types` (Delivery, RouteStop, RouteCost)."""

from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

Priority = Literal["low", "normal", "high"]


class GeoPoint(BaseModel):
    """GeoJSON point. Longitude first, then latitude."""

    type: Literal["Point"] = "Point"
    coordinates: tuple[
        Annotated[float, Field(ge=-180, le=180)],
        Annotated[float, Field(ge=-90, le=90)],
    ]


class TimeWindow(BaseModel):
    start: datetime
    end: datetime

    @model_validator(mode="after")
    def _start_before_end(self) -> "TimeWindow":
        if self.end <= self.start:
            raise ValueError("time window end must be after start")
        return self


class Stop(BaseModel):
    """A delivery to be served."""

    id: str = Field(min_length=1)
    address: str = ""
    location: GeoPoint
    time_window: TimeWindow | None = Field(default=None, alias="timeWindow")
    service_minutes: int = Field(default=5, ge=0, alias="serviceMinutes")
    weight_kg: float = Field(default=0, ge=0, alias="weightKg")
    priority: Priority = "normal"

    model_config = ConfigDict(populate_by_name=True)


class VehicleSpec(BaseModel):
    id: str = Field(min_length=1)
    capacity_kg: float = Field(gt=0, alias="capacityKg")
    start_location: GeoPoint = Field(alias="startLocation")

    model_config = ConfigDict(populate_by_name=True)


class OptimizeRequest(BaseModel):
    """Input to the route solver (solver itself arrives in P5-2)."""

    stops: list[Stop] = Field(min_length=1, max_length=500)
    vehicle: VehicleSpec
    depart_at: datetime | None = Field(default=None, alias="departAt")
    constraints: dict[str, object] = Field(default_factory=dict)

    model_config = ConfigDict(populate_by_name=True)

    @model_validator(mode="after")
    def _unique_stop_ids(self) -> "OptimizeRequest":
        ids = [s.id for s in self.stops]
        if len(ids) != len(set(ids)):
            raise ValueError("stop ids must be unique")
        return self


class RouteStop(BaseModel):
    delivery_id: str = Field(alias="deliveryId")
    sequence: int = Field(ge=1)
    eta: datetime | None = None

    model_config = ConfigDict(populate_by_name=True)


class RouteCost(BaseModel):
    distance_km: float = Field(ge=0, alias="distanceKm")
    duration_minutes: float = Field(ge=0, alias="durationMinutes")

    model_config = ConfigDict(populate_by_name=True)


class OptimizeResponse(BaseModel):
    route: list[RouteStop]
    cost: RouteCost
    solver: Literal["ortools", "greedy", "last_known_good"]
    # Stops that could not be served (unreachable time window or over capacity).
    unassigned: list[str] = Field(default_factory=list)


class HealthResponse(BaseModel):
    status: Literal["ok"]
    service: str
    version: str
