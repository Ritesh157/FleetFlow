"""Solver result -> short plain-language summary.

Facts (totals, late stops) are computed here in code; the LLM only phrases them. If the LLM is
unavailable or returns junk, a deterministic template is used so a route is never blocked.
"""

import json
import logging
from datetime import datetime
from typing import Any

from app.llm.client import LLMClient, LLMError
from app.llm.prompts import ROUTE_SUMMARY, fence
from app.schemas import OptimizeResponse, Stop, SummarizeRouteResponse

log = logging.getLogger(__name__)

MAX_SUMMARY_CHARS = 800
MAX_LISTED = 10  # cap late/unassigned stops sent to the prompt

_SOLVER_NOTE = {
    "ortools": None,
    "greedy": "a simpler backup method because the optimizer timed out",
    "last_known_good": "the last saved route because a new one could not be computed",
}


def build_facts(stops: list[Stop], result: OptimizeResponse) -> dict[str, Any]:
    """Compute everything the summary may state. The LLM never does arithmetic."""
    by_id = {s.id: s for s in stops}
    etas = [r.eta for r in result.route if r.eta is not None]
    late: list[dict[str, Any]] = []
    for rs in result.route:
        stop = by_id.get(rs.delivery_id)
        if stop is None or stop.time_window is None or rs.eta is None:
            continue
        minutes = _minutes_late(rs.eta, stop.time_window.end)
        if minutes is not None and minutes > 0:
            late.append(
                {"stop": rs.delivery_id, "address": fence(stop.address), "minutes_late": minutes}
            )
    return {
        "stops_served": len(result.route),
        "stops_unassigned": len(result.unassigned),
        "unassigned_stop_ids": result.unassigned[:MAX_LISTED],
        "total_distance_km": round(result.cost.distance_km, 1),
        "total_duration": _fmt_duration(result.cost.duration_minutes),
        "first_eta": min(etas).isoformat() if etas else None,
        "last_eta": max(etas).isoformat() if etas else None,
        "late_stops_count": len(late),
        "late_stops": late[:MAX_LISTED],
        "solver_note": _SOLVER_NOTE[result.solver],
    }


async def summarize_route(
    client: LLMClient | None, stops: list[Stop], result: OptimizeResponse
) -> SummarizeRouteResponse:
    """Never raises for LLM problems: falls back to the template summary."""
    facts = build_facts(stops, result)
    if not result.route:  # nothing to describe; skip the LLM call
        return SummarizeRouteResponse(summary=template_summary(facts), source="template")
    if client is not None:
        try:
            text = (await client.complete(ROUTE_SUMMARY, route_json=json.dumps(facts))).strip()
        except LLMError as exc:
            log.warning("route summary LLM failed, using template: %s", exc)
        else:
            if text and len(text) <= MAX_SUMMARY_CHARS:
                return SummarizeRouteResponse(summary=text, source="llm")
            log.warning("route summary LLM output rejected (len=%d)", len(text))
    return SummarizeRouteResponse(summary=template_summary(facts), source="template")


def template_summary(facts: dict[str, Any]) -> str:
    if facts["stops_served"] == 0:
        n = facts["stops_unassigned"]
        return f"No stops could be scheduled ({n} unassigned)." if n else "This route has no stops."
    parts = [
        f"This route has {facts['stops_served']} stops, about "
        f"{facts['total_distance_km']} km and {facts['total_duration']} of driving."
    ]
    if facts["late_stops_count"]:
        parts.append(f"{facts['late_stops_count']} stop(s) are expected to arrive late.")
    if facts["stops_unassigned"]:
        parts.append(f"{facts['stops_unassigned']} stop(s) could not be assigned.")
    if facts["solver_note"]:
        parts.append(f"It was built with {facts['solver_note']}.")
    return " ".join(parts)


def _minutes_late(eta: datetime, end: datetime) -> int | None:
    try:
        return int((eta - end).total_seconds() // 60)
    except TypeError:  # naive vs aware datetimes
        return None


def _fmt_duration(minutes: float) -> str:
    total = round(minutes)
    h, m = divmod(total, 60)
    return f"{h}h {m}m" if h else f"{m}m"
