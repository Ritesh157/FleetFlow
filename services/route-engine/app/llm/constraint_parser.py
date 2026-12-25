"""Free-text constraints -> validated structured rules (LLM output is never trusted as-is)."""

import logging
from typing import Any

from pydantic import TypeAdapter, ValidationError

from app.llm.client import LLMClient
from app.llm.prompts import CONSTRAINT_PARSER, fence
from app.schemas import ConstraintRule, ParseConstraintsResponse

log = logging.getLogger(__name__)

_rule_adapter: TypeAdapter[ConstraintRule] = TypeAdapter(ConstraintRule)


async def parse_constraints(
    client: LLMClient, text: str, stop_ids: list[str]
) -> ParseConstraintsResponse:
    """Ask the LLM to structure `text`; keep only rules that validate against known stops.

    Invalid or unknown-stop rules are reported in `unparsed` rather than raising, so one bad
    rule never discards the rest. Raises `LLMError` only if the call itself fails.
    """
    data = await client.complete_json(
        CONSTRAINT_PARSER,
        stop_ids=", ".join(stop_ids) if stop_ids else "(none)",
        constraints=fence(text),
    )
    known = set(stop_ids)
    rules: list[ConstraintRule] = []
    unparsed = _as_strings(data.get("unparsed"))

    raw_rules = data.get("rules")
    for raw in raw_rules if isinstance(raw_rules, list) else []:
        try:
            rule = _rule_adapter.validate_python(raw)
        except ValidationError:
            unparsed.append(_describe(raw))
            continue
        if rule.stop_id is not None and rule.stop_id not in known:
            log.info("dropping rule for unknown stop %r", rule.stop_id)
            unparsed.append(_describe(raw))
            continue
        rules.append(rule)
    return ParseConstraintsResponse(rules=rules, unparsed=unparsed)


def _as_strings(value: Any) -> list[str]:
    return [str(v) for v in value] if isinstance(value, list) else []


def _describe(raw: Any) -> str:
    return f"Rejected rule: {raw}"[:300]
