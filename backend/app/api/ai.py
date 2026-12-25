"""Real-AI endpoints (Phase 2) with honest fallbacks.

Every endpoint returns {"result": str, "source": "ai" | "fallback", ...}.
- source="ai": a real LLM (Gemini by default) generated the text.
- source="fallback": no API key is configured, or the provider failed,
  so a template/rule-based answer is returned and labelled as such.
The frontend must show this label to the user — never present a
fallback as AI output.
"""

from __future__ import annotations

import logging
import re
import threading
import time
from collections import defaultdict, deque
from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field, field_validator

from app.core.config import settings
from app.services.llm_service import (
    LLMError,
    LLMNotConfigured,
    ai_status,
    generate_text,
)

router = APIRouter(prefix="/ai", tags=["ai"])

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Simple in-memory per-IP rate limiting (protects the free-tier quota).
# Resets on server restart; fine for a single-instance deployment.
# ---------------------------------------------------------------------------
_RATE_WINDOW_SECONDS = 3600
_hits: dict[str, deque] = defaultdict(deque)
_hits_lock = threading.Lock()


def reset_rate_limits() -> None:
    """Test helper."""
    with _hits_lock:
        _hits.clear()


def check_rate_limit(request: Request) -> None:
    limit = max(1, settings.AI_RATE_LIMIT_PER_HOUR)
    client_ip = request.client.host if request.client else "unknown"
    now = time.monotonic()
    with _hits_lock:
        window = _hits[client_ip]
        while window and now - window[0] > _RATE_WINDOW_SECONDS:
            window.popleft()
        if len(window) >= limit:
            raise HTTPException(
                status_code=429,
                detail="AI rate limit reached. Please try again later.",
            )
        window.append(now)


# ---------------------------------------------------------------------------
# Request models (length-limited so prompts stay small and cheap)
# ---------------------------------------------------------------------------
def _strip(value):
    return value.strip() if isinstance(value, str) else value


class CoverLetterRequest(BaseModel):
    job_title: str = Field(min_length=1, max_length=120)
    company_name: str = Field(min_length=1, max_length=120)
    skills: str = Field(default="", max_length=500)
    job_details: str = Field(default="", max_length=4000)
    tone: str = Field(default="Professional", max_length=30)
    candidate_name: str = Field(default="", max_length=80)

    _clean = field_validator("*", mode="before")(_strip)


class ChatMessage(BaseModel):
    role: str = Field(max_length=20)
    text: str = Field(min_length=1, max_length=1000)

    _clean = field_validator("*", mode="before")(_strip)


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=1000)
    history: list[ChatMessage] = Field(default_factory=list, max_length=10)

    _clean = field_validator("message", mode="before")(_strip)


class InterviewFeedbackRequest(BaseModel):
    question: str = Field(min_length=1, max_length=1000)
    answer: str = Field(min_length=1, max_length=6000)
    company: str = Field(default="", max_length=80)
    role: str = Field(default="", max_length=120)
    level: str = Field(default="Entry Level", max_length=40)

    _clean = field_validator("*", mode="before")(_strip)


class ResumeFeedbackRequest(BaseModel):
    resume_text: str = Field(min_length=20, max_length=20000)
    target_role: str = Field(default="", max_length=120)
    job_description: str = Field(default="", max_length=8000)

    _clean = field_validator("*", mode="before")(_strip)


# ---------------------------------------------------------------------------
# Shared system prompt rules
# ---------------------------------------------------------------------------
BASE_RULES = (
    "You are CareerPilot AI, a career assistant for students and fresh "
    "graduates in Pakistan. Be practical, encouraging and concise. "
    "Never invent experience, employers, degrees, metrics or achievements "
    "the user did not provide. If information is missing, use a clear "
    "placeholder like [Your Name] instead of making something up. "
    "Do not claim years of professional experience for intern or "
    "entry-level roles."
)


def _run(system_prompt: str, user_prompt: str, fallback_text: str) -> dict:
    """Try the LLM; on any failure return the labelled fallback."""
    try:
        result = generate_text(system_prompt, user_prompt)
        return {"result": result.text, "source": "ai", "model": result.model}
    except LLMNotConfigured as exc:
        # Safe to log: message explains missing config, never contains the key.
        logger.warning("LLM not configured, serving template fallback: %s", exc)
        print(f"LLM not configured, serving template fallback: {exc}", flush=True)
        return {
            "result": fallback_text,
            "source": "fallback",
            "model": None,
            "fallback_reason": "ai_not_configured",
        }
    except LLMError as exc:
        # Safe to log: message holds provider HTTP status + short detail
        # snippet only. The API key travels in a header and is never logged;
        # prompts/user content are not logged either.
        logger.warning("LLM provider error, serving template fallback: %s", exc)
        print(f"LLM provider error, serving template fallback: {exc}", flush=True)
        return {
            "result": fallback_text,
            "source": "fallback",
            "model": None,
            "fallback_reason": "ai_provider_error",
        }


# ---------------------------------------------------------------------------
# Fallbacks (template / rule-based, clearly labelled via source="fallback")
# ---------------------------------------------------------------------------
def fallback_cover_letter(req: CoverLetterRequest) -> str:
    skills = [s.strip() for s in req.skills.split(",") if s.strip()]
    skills_text = ", ".join(skills[:4]) if skills else "relevant technical skills"
    name = req.candidate_name or "[Your Name]"
    today = date.today().strftime("%B %d, %Y")
    is_intern = "intern" in req.job_title.lower()
    opening = (
        f"I am a recent graduate applying for the {req.job_title} position at "
        f"{req.company_name}. Through my studies and projects I have built "
        f"hands-on skills in {skills_text}, and I am eager to learn from a "
        f"real team while contributing from day one."
        if is_intern
        else f"I am writing to apply for the {req.job_title} position at "
        f"{req.company_name}. My background includes hands-on project work "
        f"with {skills_text}."
    )
    details_line = (
        f"\n\nYour posting mentions: \"{req.job_details[:200].strip()}...\" "
        "This matches the direction of my recent project work, and I would "
        "welcome the chance to discuss it in an interview."
        if req.job_details
        else ""
    )
    return (
        f"{today}\n\nHiring Manager\n{req.company_name}\n\n"
        f"Subject: Application for {req.job_title}\n\n"
        f"Dear Hiring Team at {req.company_name},\n\n"
        f"{opening}{details_line}\n\n"
        "Thank you for your time and consideration. I would welcome the "
        "opportunity to discuss how my skills and projects fit this role.\n\n"
        f"Sincerely,\n{name}\n[Your Email] | [Your GitHub]"
    )


def fallback_chat(message: str) -> str:
    q = message.lower()
    if "ats" in q or "keyword" in q:
        return (
            "To pass ATS keyword filters: use standard section headings "
            "(Education, Skills, Projects, Experience), mirror the exact "
            "skill names from the job description where they honestly apply "
            "to you, keep the layout simple (no tables or text boxes), and "
            "save as PDF. Tailor the skills section for every application."
        )
    if "interview" in q:
        return (
            "Interview prep basics: prepare a 60-second introduction, be "
            "ready to explain your final-year project end to end (problem, "
            "your role, tech stack, what you would improve), revise core "
            "concepts for the role, and practise answers out loud using "
            "the Mock Interview tab."
        )
    if "resume" in q or "cv" in q:
        return (
            "A strong fresh-graduate resume is one page: contact + GitHub "
            "links, a 2-line summary, education, skills grouped by type, "
            "and 2-3 projects with what you built and which technologies "
            "you used. Only claim results you can explain in an interview."
        )
    if "intern" in q or "job" in q or "apply" in q:
        return (
            "For internships/jobs in Pakistan: keep one main GitHub with a "
            "pinned project and a clear README, apply on Rozee.pk, LinkedIn "
            "and company career pages, track every application in the Job "
            "Tracker tab, and tailor your resume keywords to each posting."
        )
    return (
        "I can help with resumes, ATS keywords, cover letters, interview "
        "prep and finding internships. Try asking, for example: \"How do I "
        "beat ATS keyword filters?\" or \"How should I prepare for an AI "
        "internship interview?\""
    )


def _heuristic_score(answer: str) -> int:
    words = len(answer.split())
    score = 45
    if words >= 40:
        score += 15
    if words >= 90:
        score += 15
    if words >= 160:
        score += 10
    if any(term in answer.lower() for term in ("example", "because", "trade-off", "tradeoff")):
        score += 8
    return min(score, 90)


def fallback_interview_feedback(req: InterviewFeedbackRequest) -> tuple[str, int]:
    score = _heuristic_score(req.answer)
    text = (
        f"Score rationale: {score}/100 (rule-based estimate from answer "
        "length and structure only — not an AI judgement).\n\n"
        "Strengths:\n"
        "- You attempted the question in your own words.\n"
        "- Keep the answer structured: definition, how it works, example.\n\n"
        "Improvements:\n"
        "- Add a concrete example from your own project.\n"
        "- Mention trade-offs and edge cases, not only the happy path.\n"
        "- End with how you would apply this in a real team.\n\n"
        "Better answer outline:\n"
        "1. One-line definition / direct answer.\n"
        "2. How it works, step by step.\n"
        "3. Example from your project or coursework.\n"
        "4. Trade-offs, limits, and what you would do differently."
    )
    return text, score


def fallback_resume_feedback(req: ResumeFeedbackRequest) -> str:
    text_lower = req.resume_text.lower()
    checks = {
        "GitHub link": "github" in text_lower,
        "Email address": "@" in req.resume_text,
        "Projects section": "project" in text_lower,
        "Skills section": "skill" in text_lower,
        "Education section": "education" in text_lower or "university" in text_lower,
    }
    present = [name for name, ok in checks.items() if ok]
    missing = [name for name, ok in checks.items() if not ok]
    lines = [
        "Rule-based resume checklist (not AI feedback):",
        "",
        "Found: " + (", ".join(present) if present else "none of the basics"),
        "Missing / check: " + (", ".join(missing) if missing else "nothing obvious"),
        "",
        "Tips: keep it to one page, group skills, describe 2-3 projects "
        "with technologies used, and mirror honest keywords from the job "
        "description.",
    ]
    if req.target_role:
        lines.append(f"Tailor the summary and skills order for: {req.target_role}.")
    return "\n".join(lines)


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------
@router.get("/status")
def status():
    return ai_status()


@router.post("/cover-letter", dependencies=[Depends(check_rate_limit)])
def cover_letter(req: CoverLetterRequest):
    user_prompt = (
        f"Write a {req.tone.lower()} cover letter (250-320 words) for this "
        f"application.\nJob title: {req.job_title}\nCompany: {req.company_name}\n"
        f"Candidate skills (only use these): {req.skills or 'not provided'}\n"
        f"Candidate name: {req.candidate_name or '[Your Name]'}\n"
        f"Job details: {req.job_details or 'not provided'}\n"
        "Format: date line omitted, subject line, greeting, 3 short "
        "paragraphs, sign-off with placeholders for email/GitHub if unknown."
    )
    return _run(BASE_RULES, user_prompt, fallback_cover_letter(req))


@router.post("/chat", dependencies=[Depends(check_rate_limit)])
def chat(req: ChatRequest):
    history_text = "\n".join(
        f"{m.role}: {m.text}" for m in req.history[-6:]
    )
    user_prompt = (
        "Answer this career question. Stay scoped to career advice "
        "(resumes, ATS, cover letters, interviews, internships/jobs, "
        "skills and portfolio). If the question is unrelated, politely "
        "redirect to career topics. Keep it under 180 words.\n"
        + (f"Recent conversation:\n{history_text}\n" if history_text else "")
        + f"User: {req.message}"
    )
    return _run(BASE_RULES, user_prompt, fallback_chat(req.message))


@router.post("/interview-feedback", dependencies=[Depends(check_rate_limit)])
def interview_feedback(req: InterviewFeedbackRequest):
    user_prompt = (
        f"Evaluate this mock interview answer.\nCompany: {req.company or 'General'}\n"
        f"Role: {req.role or 'Software / AI'}\nLevel: {req.level}\n"
        f"Question: {req.question}\nCandidate answer: {req.answer}\n\n"
        "Reply in exactly this structure:\n"
        "SCORE: <0-100>\n"
        "Score rationale: <2 sentences>\n"
        "Strengths:\n- <point>\n- <point>\n"
        "Improvements:\n- <point>\n- <point>\n"
        "Better answer outline:\n1. <step>\n2. <step>\n3. <step>"
    )
    fallback_text, fallback_score = fallback_interview_feedback(req)
    response = _run(BASE_RULES, user_prompt, fallback_text)
    if response["source"] == "ai":
        match = re.search(r"SCORE:\s*(\d{1,3})", response["result"])
        response["score"] = (
            max(0, min(100, int(match.group(1)))) if match else None
        )
    else:
        response["score"] = fallback_score
    return response


@router.post("/resume-feedback", dependencies=[Depends(check_rate_limit)])
def resume_feedback(req: ResumeFeedbackRequest):
    user_prompt = (
        "Review this resume text for a fresh graduate and give specific, "
        "honest feedback.\n"
        f"Target role: {req.target_role or 'not specified'}\n"
        f"Job description: {req.job_description or 'not provided'}\n"
        f"Resume:\n{req.resume_text}\n\n"
        "Structure: Overall impression (2 sentences), Strengths (3 bullets), "
        "Fix these first (3-5 bullets, most important first), Missing "
        "keywords for the target role (only if a job description was given)."
    )
    return _run(BASE_RULES, user_prompt, fallback_resume_feedback(req))
