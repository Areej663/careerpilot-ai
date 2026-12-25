"""LLM access for CareerPilot AI (Phase 2).

Stdlib-only HTTP (urllib) so no extra dependency is needed. Supports:
- Gemini (default): Google AI Studio generateContent REST API.
  Free API key: https://aistudio.google.com/apikey
- OpenAI-compatible: chat completions (OpenAI, Groq, OpenRouter, ...),
  base URL configurable via LLM_BASE_URL.

The API key is read from server-side settings only and is never logged
or returned to clients. When no key is configured, callers must use
their template/rule-based fallback and label it as such.
"""

from __future__ import annotations

import json
import urllib.error
import urllib.request
from dataclasses import dataclass

from app.core.config import settings


class LLMNotConfigured(Exception):
    """Raised when no LLM API key is configured on the server."""


class LLMError(Exception):
    """Raised when the provider call fails. Message never contains the key."""


@dataclass
class LLMResult:
    text: str
    provider: str
    model: str


def _http_post_json(url: str, headers: dict, payload: dict, timeout: float) -> dict:
    """POST JSON and return parsed JSON. Separated for easy mocking in tests."""
    request = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json", **headers},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        # Read a short snippet for debugging; it cannot contain our key
        # because we send the key in a header, never in the body/URL.
        detail = ""
        try:
            detail = exc.read().decode("utf-8", errors="ignore")[:300]
        except Exception:
            pass
        raise LLMError(f"LLM provider returned HTTP {exc.code}: {detail}") from exc
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        raise LLMError(f"Could not reach LLM provider: {exc}") from exc
    except (json.JSONDecodeError, UnicodeDecodeError) as exc:
        raise LLMError("LLM provider returned an unreadable response.") from exc


def _generate_gemini(system_prompt: str, user_prompt: str, max_output_tokens: int) -> LLMResult:
    model = settings.llm_model
    url = (
        "https://generativelanguage.googleapis.com/v1beta/models/"
        f"{model}:generateContent"
    )
    payload = {
        "systemInstruction": {"parts": [{"text": system_prompt}]},
        "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
        "generationConfig": {
            "temperature": 0.7,
            "maxOutputTokens": max_output_tokens,
        },
    }
    data = _http_post_json(
        url,
        {"x-goog-api-key": settings.LLM_API_KEY.strip()},
        payload,
        settings.LLM_TIMEOUT_SECONDS,
    )
    try:
        parts = data["candidates"][0]["content"]["parts"]
        text = "".join(part.get("text", "") for part in parts).strip()
    except (KeyError, IndexError, TypeError) as exc:
        raise LLMError("Gemini response did not contain text.") from exc
    if not text:
        raise LLMError("Gemini returned an empty response.")
    return LLMResult(text=text, provider="gemini", model=model)


def _generate_openai_compatible(
    system_prompt: str, user_prompt: str, max_output_tokens: int
) -> LLMResult:
    model = settings.llm_model
    base_url = (settings.LLM_BASE_URL.strip() or "https://api.openai.com/v1").rstrip("/")
    payload = {
        "model": model,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
        "temperature": 0.7,
        "max_tokens": max_output_tokens,
    }
    data = _http_post_json(
        f"{base_url}/chat/completions",
        {"Authorization": f"Bearer {settings.LLM_API_KEY.strip()}"},
        payload,
        settings.LLM_TIMEOUT_SECONDS,
    )
    try:
        text = data["choices"][0]["message"]["content"].strip()
    except (KeyError, IndexError, TypeError, AttributeError) as exc:
        raise LLMError("LLM response did not contain text.") from exc
    if not text:
        raise LLMError("LLM returned an empty response.")
    return LLMResult(text=text, provider="openai", model=model)


def generate_text(
    system_prompt: str, user_prompt: str, max_output_tokens: int = 1200
) -> LLMResult:
    """Generate text with the configured provider.

    Raises LLMNotConfigured when no key is set, LLMError on provider
    failure. Callers decide the fallback; this never fakes AI output.
    """
    if not settings.ai_configured:
        raise LLMNotConfigured("LLM_API_KEY is not configured on the server.")
    provider = settings.llm_provider
    if provider == "gemini":
        return _generate_gemini(system_prompt, user_prompt, max_output_tokens)
    if provider in ("openai", "openai-compatible"):
        return _generate_openai_compatible(system_prompt, user_prompt, max_output_tokens)
    raise LLMError(f"Unsupported LLM_PROVIDER: {provider!r} (use 'gemini' or 'openai').")


def ai_status() -> dict:
    """Public status — safe to expose; contains no secret material."""
    return {
        "ai_configured": settings.ai_configured,
        "provider": settings.llm_provider,
        "model": settings.llm_model if settings.ai_configured else None,
    }
