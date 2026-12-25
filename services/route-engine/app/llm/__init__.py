"""LLM layer: OpenAI client wrapper and prompt templates.

The LLM only parses free-text constraints and writes summaries; it never solves routes.
"""

from app.llm.client import LLMClient, LLMError, LLMNotConfiguredError, get_llm_client
from app.llm.prompts import (
    CONSTRAINT_PARSER,
    ROUTE_SUMMARY,
    PromptTemplate,
    RenderedPrompt,
)

__all__ = [
    "CONSTRAINT_PARSER",
    "ROUTE_SUMMARY",
    "LLMClient",
    "LLMError",
    "LLMNotConfiguredError",
    "PromptTemplate",
    "RenderedPrompt",
    "get_llm_client",
]
