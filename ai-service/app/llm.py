"""Talks to the language model. Everything it is sent must already be without private details."""

import asyncio
import json
import logging

import httpx
from pydantic import BaseModel, ValidationError

from app.config import Settings

LONGEST_PAUSE = 10
"""Seconds. The model says how long it is busy; only a short time is worth waiting for."""

log = logging.getLogger("uvicorn.error")


class ModelProblem(Exception):
    """Never holds anything of the document or the key."""

    def __init__(self, code: str) -> None:
        super().__init__(code)
        self.code = code


async def ask_model[T: BaseModel](
    instructions: str,
    text: str,
    shape: type[T],
    schema: dict[str, object],
    max_tokens: int,
    settings: Settings,
) -> T:
    """The answer in the given shape. Raises ModelProblem when there is no usable one."""
    body: dict[str, object] = {
        "model": settings.llm_model,
        "messages": [{"role": "system", "content": instructions}, {"role": "user", "content": text}],
        "temperature": 0.2,
        "max_completion_tokens": max_tokens,
        "response_format": {
            "type": "json_schema",
            "json_schema": {"name": shape.__name__.lower(), "strict": True, "schema": schema},
        },
    }
    if "gpt-oss" in settings.llm_model:
        body["reasoning_effort"] = "low"
    key = settings.llm_api_key.get_secret_value()
    try:
        async with httpx.AsyncClient(timeout=90) as client:
            for attempt in range(2):
                response = await client.post(
                    f"{settings.llm_url.rstrip('/')}/chat/completions",
                    json=body,
                    headers={"Authorization": f"Bearer {key}"} if key else {},
                )
                pause = _pause(response)
                if attempt or pause is None:
                    break
                await asyncio.sleep(pause)
    except httpx.HTTPError as error:
        log.warning("The language model was not reached: %s", type(error).__name__)
        raise ModelProblem("LLM_BUSY") from None
    if response.status_code != 200:
        log.warning("The language model answered with status %s", response.status_code)
        if response.status_code in (401, 403):
            raise ModelProblem("LLM_KEY")
        raise ModelProblem(
            "LLM_BUSY" if response.status_code == 429 or response.status_code >= 500 else "LLM_FAILED"
        )
    try:
        return shape.model_validate(json.loads(response.json()["choices"][0]["message"]["content"]))
    except (ValueError, KeyError, IndexError, TypeError, ValidationError):
        raise ModelProblem("LLM_FAILED") from None


def _pause(response: httpx.Response) -> float | None:
    if response.status_code != 429:
        return None
    try:
        seconds = float(response.headers.get("retry-after", ""))
    except ValueError:
        return None
    return seconds if 0 <= seconds <= LONGEST_PAUSE else None
