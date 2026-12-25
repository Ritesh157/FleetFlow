"""Thin OpenAI wrapper: config, timeouts/retries, JSON mode, and a single error type."""

import json
import logging
from functools import lru_cache
from typing import Any

import openai
from openai import AsyncOpenAI

from app.config import Settings, get_settings
from app.llm.prompts import PromptTemplate

log = logging.getLogger(__name__)


class LLMError(Exception):
    """Any failure talking to or parsing output from the LLM."""


class LLMNotConfiguredError(LLMError):
    """OPENAI_API_KEY is missing."""


class LLMClient:
    def __init__(self, settings: Settings, client: AsyncOpenAI | None = None) -> None:
        if client is None:
            if not settings.openai_api_key:
                raise LLMNotConfiguredError("OPENAI_API_KEY is not set")
            client = AsyncOpenAI(
                api_key=settings.openai_api_key,
                timeout=settings.openai_timeout_seconds,
                max_retries=settings.openai_max_retries,
            )
        self._client = client
        self._model = settings.openai_model

    async def complete(self, template: PromptTemplate, **values: str) -> str:
        """Render `template` and return the model's text (JSON text if `expects_json`)."""
        prompt = template.render(**values)
        kwargs: dict[str, Any] = {}
        if template.expects_json:
            kwargs["response_format"] = {"type": "json_object"}
        try:
            resp = await self._client.chat.completions.create(
                model=self._model,
                messages=prompt.as_messages(),  # type: ignore[arg-type]
                temperature=0,
                **kwargs,
            )
        except openai.OpenAIError as exc:
            log.warning("OpenAI call failed for %s: %s", template.name, type(exc).__name__)
            raise LLMError(f"OpenAI request failed: {type(exc).__name__}") from exc
        content = resp.choices[0].message.content if resp.choices else None
        if not content:
            raise LLMError("OpenAI returned an empty response")
        return content

    async def complete_json(self, template: PromptTemplate, **values: str) -> dict[str, Any]:
        """Like `complete`, but parses the reply as a JSON object."""
        text = await self.complete(template, **values)
        try:
            data = json.loads(text)
        except json.JSONDecodeError as exc:
            raise LLMError("OpenAI returned invalid JSON") from exc
        if not isinstance(data, dict):
            raise LLMError("OpenAI returned JSON that is not an object")
        return data


@lru_cache
def get_llm_client() -> LLMClient:
    """Process-wide client; raises LLMNotConfiguredError when no API key is set."""
    return LLMClient(get_settings())
