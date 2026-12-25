"""Phase 2 AI endpoint tests. No real API key, no provider network:
the LLM HTTP layer is mocked."""

import os
import sys
from unittest import mock

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from fastapi.testclient import TestClient  # noqa: E402

from app.api import ai as ai_api  # noqa: E402
from app.core.config import settings  # noqa: E402
from app.main import app  # noqa: E402
from app.services import llm_service  # noqa: E402

client = TestClient(app)


def setup_function():
    ai_api.reset_rate_limits()
    settings.LLM_API_KEY = ""
    settings.LLM_PROVIDER = "gemini"
    settings.LLM_MODEL = ""
    settings.AI_RATE_LIMIT_PER_HOUR = 20


def test_status_without_key():
    r = client.get("/ai/status")
    assert r.status_code == 200
    body = r.json()
    assert body["ai_configured"] is False
    assert body["provider"] == "gemini"
    assert body["model"] is None
    assert "key" not in str(body).lower().replace("ai_configured", "")


def test_cover_letter_fallback_without_key():
    r = client.post(
        "/ai/cover-letter",
        json={
            "job_title": "AI Intern",
            "company_name": "Example Tech",
            "skills": "Python, React",
        },
    )
    assert r.status_code == 200
    body = r.json()
    assert body["source"] == "fallback"
    assert body["fallback_reason"] == "ai_not_configured"
    assert "Example Tech" in body["result"]
    # Intern letter must not claim years of experience.
    assert "years of experience" not in body["result"].lower()
    assert "throughout my career" not in body["result"].lower()


def test_chat_and_interview_and_resume_fallbacks():
    r = client.post("/ai/chat", json={"message": "How do I beat ATS filters?"})
    assert r.json()["source"] == "fallback"
    assert "ATS" in r.json()["result"]

    r = client.post(
        "/ai/interview-feedback",
        json={
            "question": "What is overfitting?",
            "answer": "Overfitting is when a model memorises training data "
            "instead of learning general patterns, because it is too complex. "
            "For example in my project I used cross-validation to detect it.",
            "level": "Entry Level",
        },
    )
    body = r.json()
    assert body["source"] == "fallback"
    assert isinstance(body["score"], int)
    assert "rule-based" in body["result"].lower()

    r = client.post(
        "/ai/resume-feedback",
        json={
            "resume_text": "Areej Example\nSkills: Python, React\n"
            "Projects: CareerPilot\nEducation: BS Computer Science, Example University\n"
            "GitHub: github.com/example",
            "target_role": "AI Intern",
        },
    )
    assert r.json()["source"] == "fallback"
    assert "checklist" in r.json()["result"].lower()


def test_ai_source_when_provider_succeeds_gemini():
    settings.LLM_API_KEY = "test-key-not-real"
    fake = {
        "candidates": [
            {"content": {"parts": [{"text": "SCORE: 82\nScore rationale: Good."}]}}
        ]
    }
    with mock.patch.object(llm_service, "_http_post_json", return_value=fake) as mocked:
        r = client.post(
            "/ai/interview-feedback",
            json={"question": "Q?", "answer": "A reasonably detailed answer."},
        )
    body = r.json()
    assert body["source"] == "ai"
    assert body["model"] == "gemini-3.5-flash-lite"
    assert body["score"] == 82
    # Key sent via header, never in URL.
    url, headers = mocked.call_args[0][0], mocked.call_args[0][1]
    assert "test-key-not-real" not in url
    assert headers["x-goog-api-key"] == "test-key-not-real"


def test_ai_source_openai_compatible():
    settings.LLM_PROVIDER = "openai"
    settings.LLM_API_KEY = "test-key-not-real"
    fake = {"choices": [{"message": {"content": "Hello from the model."}}]}
    with mock.patch.object(llm_service, "_http_post_json", return_value=fake):
        r = client.post("/ai/chat", json={"message": "Resume tips?"})
    body = r.json()
    assert body["source"] == "ai"
    assert body["model"] == "gpt-4o-mini"
    assert body["result"] == "Hello from the model."


def test_provider_failure_falls_back_honestly():
    settings.LLM_API_KEY = "test-key-not-real"
    with mock.patch.object(
        llm_service, "_http_post_json", side_effect=llm_service.LLMError("boom")
    ):
        r = client.post("/ai/chat", json={"message": "Interview tips?"})
    body = r.json()
    assert body["source"] == "fallback"
    assert body["fallback_reason"] == "ai_provider_error"
    assert "test-key-not-real" not in r.text


def test_validation_rejects_empty_and_oversized():
    assert client.post("/ai/chat", json={"message": "   "}).status_code == 422
    assert (
        client.post("/ai/chat", json={"message": "x" * 1001}).status_code == 422
    )
    assert (
        client.post(
            "/ai/cover-letter", json={"job_title": "", "company_name": "X"}
        ).status_code
        == 422
    )


def test_rate_limit():
    settings.AI_RATE_LIMIT_PER_HOUR = 3
    for _ in range(3):
        assert client.post("/ai/chat", json={"message": "hi"}).status_code == 200
    assert client.post("/ai/chat", json={"message": "hi"}).status_code == 429
