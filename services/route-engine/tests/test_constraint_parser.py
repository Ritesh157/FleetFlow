from types import SimpleNamespace
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.llm import LLMClient, LLMError
from app.llm.constraint_parser import parse_constraints
from app.routers import constraints as constraints_router
from main import app


class FakeLLM(LLMClient):
    def __init__(self, reply: dict[str, Any] | Exception) -> None:
        super().__init__(Settings(openai_api_key="k"), client=SimpleNamespace())  # type: ignore[arg-type]
        self.reply = reply
        self.values: dict[str, str] = {}

    async def complete_json(self, template: Any, **values: str) -> dict[str, Any]:
        self.values = values
        if isinstance(self.reply, Exception):
            raise self.reply
        return self.reply


STOPS = ["a", "b"]


async def test_valid_rules_parsed() -> None:
    llm = FakeLLM(
        {
            "rules": [
                {
                    "type": "time_window",
                    "stop_id": "a",
                    "params": {"start": "09:00", "end": "11:30"},
                },
                {"type": "priority", "stop_id": "b", "params": {"priority": "high"}},
                {"type": "service_time", "stop_id": None, "params": {"minutes": 10}},
            ],
            "unparsed": ["be nice"],
        }
    )
    out = await parse_constraints(llm, "text", STOPS)
    assert [r.type for r in out.rules] == ["time_window", "priority", "service_time"]
    assert out.unparsed == ["be nice"]
    assert "<user_input>" in llm.values["constraints"]
    assert llm.values["stop_ids"] == "a, b"


@pytest.mark.parametrize(
    "bad",
    [
        {"type": "time_window", "stop_id": "a", "params": {"start": "25:00"}},
        {"type": "time_window", "stop_id": "a", "params": {"start": "11:00", "end": "09:00"}},
        {"type": "time_window", "stop_id": "a", "params": {}},
        {"type": "priority", "stop_id": "a", "params": {"priority": "urgent"}},
        {"type": "teleport", "stop_id": None, "params": {}},
        {"type": "priority", "stop_id": "ghost", "params": {"priority": "high"}},
        "garbage",
    ],
)
async def test_invalid_rules_moved_to_unparsed(bad: Any) -> None:
    good = {"type": "other", "stop_id": None, "params": {"text": "fragile"}}
    out = await parse_constraints(FakeLLM({"rules": [bad, good]}), "t", STOPS)
    assert len(out.rules) == 1 and out.rules[0].type == "other"
    assert len(out.unparsed) == 1


async def test_malformed_shape_is_tolerated() -> None:
    out = await parse_constraints(FakeLLM({"rules": "nope", "unparsed": 3}), "t", [])
    assert out.rules == [] and out.unparsed == []


async def test_llm_error_propagates() -> None:
    with pytest.raises(LLMError):
        await parse_constraints(FakeLLM(LLMError("boom")), "t", STOPS)


def _post(monkeypatch: pytest.MonkeyPatch, llm: LLMClient | Exception) -> Any:
    def get() -> LLMClient:
        if isinstance(llm, Exception):
            raise llm
        return llm

    monkeypatch.setattr(constraints_router, "get_llm_client", get)
    return TestClient(app).post(
        "/constraints/parse", json={"text": "a before 11", "stopIds": ["a"]}
    )


def test_endpoint_ok(monkeypatch: pytest.MonkeyPatch) -> None:
    reply = {"rules": [{"type": "priority", "stop_id": "a", "params": {"priority": "low"}}]}
    r = _post(monkeypatch, FakeLLM(reply))
    assert r.status_code == 200 and r.json()["rules"][0]["params"] == {"priority": "low"}


def test_endpoint_llm_failure_is_502(monkeypatch: pytest.MonkeyPatch) -> None:
    assert _post(monkeypatch, FakeLLM(LLMError("down"))).status_code == 502


def test_endpoint_not_configured_is_503(monkeypatch: pytest.MonkeyPatch) -> None:
    from app.llm import LLMNotConfiguredError

    assert _post(monkeypatch, LLMNotConfiguredError("no key")).status_code == 503


def test_endpoint_rejects_empty_text() -> None:
    assert TestClient(app).post("/constraints/parse", json={"text": ""}).status_code == 422
