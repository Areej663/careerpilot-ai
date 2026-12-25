# CareerPilot AI

CareerPilot AI helps students and fresh graduates in Pakistan prepare job
applications: compare a resume against a job description, see which skills
are missing, draft a cover letter, practise interview answers, and track
applications in one place.

**Live demo:** https://careerpilot-ai-nine-mu.vercel.app/

> Status: final-year project being improved into a usable product.
> Real LLM features are implemented in the backend (Phase 2) and switch
> on when an API key is configured on the server; until then the app
> returns clearly labelled template/rule-based fallbacks (see
> "What is rule-based vs AI" below). Sample content in the app is labelled
> as sample — it is not real user data or live job listings.

## Screenshots

<!-- TODO: add real screenshots of the dashboard, resume matcher report,
     and job tracker here. Do not use stock or fake screenshots. -->

_Screenshots coming soon._

## Features

- **Resume Matcher** — upload a resume (PDF) and a job description
  (PDF/JPG/PNG); get a keyword-based match score, matched/missing skills,
  and a learning roadmap.
- **Resume Builder** — edit clearly labelled sample content, check a
  completeness estimate, and print/save as PDF.
- **Cover Letter Generator** — AI-written via the backend when configured, otherwise a labelled template draft.
- **Career Assessment** — four questions → illustrative, rule-based role
  suggestion and roadmap.
- **Mock Interview** — practice questions with typed or spoken answers
  (Web Speech API where the browser supports it); AI feedback with score
  rationale when configured, otherwise a labelled rule-based estimate.
- **AI Career Chat** — career-advice chat via the backend LLM when
  configured, otherwise labelled prepared answers.
- **AI Resume Feedback** — `POST /ai/resume-feedback` endpoint (LLM review
  or rule-based checklist fallback).
- **Job Application Tracker** — kanban/table pipeline stored in your own
  browser (`localStorage`), plus clearly labelled sample listings.
- English/Urdu label toggle, dark/light theme.

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19 + Vite, JavaScript/JSX, plain CSS |
| Backend | Python, FastAPI, pypdf; OCR via pdf2image + Tesseract for scanned files |
| Hosting | Vercel (frontend). Backend: any Python host (Render/Railway/Fly). |
| AI | Gemini API by default (free tier), or any OpenAI-compatible API; key server-side only |
| Storage | Browser `localStorage` for the tracker (no account/database yet) |

## Architecture

```text
Browser (React + Vite, hosted on Vercel)
  │
  ├─ Resume Matcher ──POST /match/files──▶ FastAPI backend
  │                                          ├─ extract text (pypdf / OCR)
  │                                          ├─ extract known skills (keyword list)
  │                                          └─ score = matched ÷ required skills
  ├─ Tracker / Builder / Assessment ──▶ localStorage + in-browser logic
  └─ Cover letter / chat / interview / resume feedback
        ──POST /ai/*──▶ FastAPI ──▶ LLM API (Gemini default, server-side key)
                             │
                             └─ no key / provider error ──▶ labelled
                                template fallback (source="fallback")
```

Every `/ai/*` response carries `source: "ai" | "fallback"` and the UI
shows that label, so template output is never presented as AI output.
`GET /ai/status` (and `/health`) report `ai_configured`, provider and
model — never the key. `/ai/*` is rate-limited per IP
(`AI_RATE_LIMIT_PER_HOUR`, default 20).

## Local setup

### Frontend

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173
```

Optional: copy the API URL into `frontend/.env` if your backend runs
elsewhere:

```bash
VITE_API_URL=http://127.0.0.1:8000
```

### Backend

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate   |   macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # fill in your own values; never commit .env
uvicorn app.main:app --reload --port 8000
```

OCR of scanned PDFs/images additionally needs Poppler and Tesseract
installed on your machine; set `POPPLER_PATH` / `TESSERACT_CMD` in
`backend/.env` if they are not on your PATH.

### Environment variables

Frontend (`frontend/.env`):

| Name | Purpose |
| --- | --- |
| `VITE_API_URL` | Backend base URL (defaults to `http://127.0.0.1:8000`) |

Backend (`backend/.env`, see `backend/.env.example`):

| Name | Purpose |
| --- | --- |
| `PROJECT_NAME`, `VERSION`, `DEBUG` | App metadata |
| `CORS_ORIGINS` | Comma-separated allowed frontend origins |
| `POPPLER_PATH`, `TESSERACT_CMD` | Optional OCR tool locations |
| `LLM_PROVIDER` | `gemini` (default) or `openai` (OpenAI-compatible) |
| `LLM_API_KEY` | Server-side only. Empty = labelled template fallbacks |
| `LLM_MODEL` | Empty = `gemini-3.5-flash-lite` / `gpt-4o-mini` |
| `LLM_BASE_URL` | OpenAI-compatible base URL override |
| `AI_RATE_LIMIT_PER_HOUR` | Per-IP cap on `/ai/*` (default 20) |

### Getting a free Gemini API key

1. Go to https://aistudio.google.com/apikey and sign in with a Google account.
2. Click **Create API key** and copy the key.
3. Locally: paste it into `backend/.env` as `LLM_API_KEY=...`
   (copy `backend/.env.example` first). Never commit `.env`.
4. When deployed: set `LLM_API_KEY` (and `LLM_PROVIDER=gemini`) in the
   hosting provider's environment-variable settings instead.
5. Restart the backend and check `GET /ai/status` → `ai_configured: true`.

## What is rule-based vs AI

Honest breakdown, so the project can be explained accurately in interviews:

**Real AI (when `LLM_API_KEY` is configured on the backend)**

- Cover letters, career chat, mock-interview feedback and resume feedback
  are generated by an LLM (Gemini by default) through FastAPI endpoints
  (`/ai/cover-letter`, `/ai/chat`, `/ai/interview-feedback`,
  `/ai/resume-feedback`). The API key never reaches the browser.
- Prompts forbid inventing experience/metrics and claiming years of
  experience for intern roles.

**Rule-based / template-based**

- Match score: known-skill keyword extraction from both documents;
  score reflects overlap between resume skills and job-description skills.
- Career assessment: fixed illustrative suggestion based on your answers.
- Sample job listings: static examples, **not** a live jobs feed.
- Fallbacks: with no key configured, a provider error, or an unreachable
  backend, the same features return template/rule-based answers that are
  labelled in the UI as template drafts / rule-based estimates.

## Deployment notes (backend)

Any host that runs Python works (Render, Railway, Fly.io, a VPS):

- Build/install: `pip install -r backend/requirements.txt`
- Start command (from `backend/`):
  `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- Environment variables: `LLM_PROVIDER=gemini`, `LLM_API_KEY=<your key>`,
  `CORS_ORIGINS=https://careerpilot-ai-nine-mu.vercel.app`
  (add your real frontend origin).
- Note: OCR of scanned files needs Poppler + Tesseract binaries on the
  host; text-based PDFs work without them.
- Frontend: set `VITE_API_URL=https://<your-backend-host>` in Vercel
  project settings and redeploy, so the live site stops defaulting to
  `http://127.0.0.1:8000`.

## Roadmap

1. ✅ Phase 1 — honest labels, no seeded personal/demo data, working
   navigation, backend requirements/CORS, this README.
2. ✅ Phase 2 (code) — real LLM endpoints with labelled fallbacks, rate
   limiting, tests. Remaining: set a real API key, deploy the backend,
   point `VITE_API_URL` at it, push to GitHub.
3. Phase 3 — accounts + saved data, real job listings source, mobile polish,
   complete Urdu translation, analytics based on real usage only.

## Author

Built by **Areej Fatima** — CS graduate (LCWU), short AI course (UET).
GitHub: https://github.com/Areej663
