<div align="center">

<a href="https://github.com/prajwalparish-git/Skill-Scout-Nexus">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/hero-dark.svg">
    <img alt="Skill Scout Nexus: an adaptive, multi-agent placement-readiness coach" src=".github/assets/hero-light.svg" width="100%">
  </picture>
</a>

<p>
  <a href="https://github.com/prajwalparish-git/Skill-Scout-Nexus/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/prajwalparish-git/Skill-Scout-Nexus/actions/workflows/ci.yml/badge.svg?branch=main"></a>
  <img alt="Python 3.13" src="https://img.shields.io/badge/python-3.13-278C93?logo=python&logoColor=white">
  <img alt="Next.js 16" src="https://img.shields.io/badge/next.js-16-black?logo=nextdotjs&logoColor=white">
  <img alt="LangGraph" src="https://img.shields.io/badge/agents-LangGraph-278C93">
  <img alt="Works offline" src="https://img.shields.io/badge/works-offline-1B6F36">
</p>

<p>
  <b>Profile a resume, close the skill gaps, practise under a critic's eye, and show the placement cell where the cohort stands.</b>
</p>

<p>
  <a href="#overview">Overview</a> ·
  <a href="#features">Features</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#configure-env">Configure .env</a> ·
  <a href="#working-offline">Working offline</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#for-developers">For developers</a>
</p>

</div>

---

## Overview

Skill Scout Nexus is an adaptive, multi-agent placement-readiness platform across **Engineering, Commerce, Law, Management, Healthcare, and Government** tracks. AI agents evaluate a student's resume against a target role, build a 7-day study roadmap, generate critic-verified quizzes, and conduct written or spoken mock interviews. Universities and corporate L&D teams get an **Organizations Portal** for bulk CSV onboarding, cohort analytics, and placement shortlists.

It runs locally in **mock mode** with zero API keys, or with live AI via **Groq**, **Google Gemini**, or **Ollama**.

---

## Features

### Candidate Journey

| Step | Capability |
|:---:|---|
| **1. Onboard & Profile** | Match a resume (`PDF`, `DOCX`, `TXT`) against any target role for readiness score, matched/missing skills, and ATS fixes. |
| **2. ATS Resume Scanner & Builder** | Live ATS scoring, skill/certificate auto-sync, and clean PDF export. |
| **3. 7-Day Study Roadmap** | Adaptive weekly study plan with free resources, micro-tasks, and `.ics` calendar export. |
| **4. Critic-Checked Quiz** | Topic quizzes verified by a LangGraph critic loop (`generate → verify → retry`) backed by a 5,300+ question bank. |
| **5. Proctored Voice & Chat Interview** | Scenario-based interviews scored on a 0–15 rubric with flags for terse, off-topic, or buzzword answers. |
| **6. Project Space & Results** | Computing project tracking and unified readiness analytics (`30% Resume + 40% Quiz + 30% Interview`). |

### Organizations Portal (`/organizations`)

- **Overview:** Cohort readiness funnel, domain/subdomain breakdown, skill-gap heatmap, and weekly trends.
- **Bulk Provisioning:** CSV upload with role mapping, welcome emails (9-digit verification code + temporary password), and credential export.
- **Student 360 & Drives:** Per-student audit trail, PDF progress reports, and recruiter-ready shortlist CSVs.

### Built-In Resilience

- **Self-healing AI & Speech:** Round-robin key pools with automatic fallback (`Groq → Gemini → Ollama → built-in`).
- **Offline-first storage:** Local SQLite for instant writes with optional background sync to PostgreSQL / Supabase.
- **Security:** PBKDF2-SHA256 (600,000 rounds) passwords, `HttpOnly` session cookies, device tracking, rate limiting, and optional `DEV_SECRET`Ops Center (`/ops`).

---

## Quick start

Requires **Python 3.13** (or 3.8+ with `bootstrap.py`), **Node.js 20+**, and **Git**.

```bash
git clone https://github.com/prajwalparish-git/Skill-Scout-Nexus.git
cd Skill-Scout-Nexus
python bootstrap.py
```

Or set up manually:

```bash
# 1. Python backend
python -m venv .venv
# Windows: .venv\Scripts\Activate.ps1  |  macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # Windows: copy .env.example .env

# 2. Next.js 16 frontend (auto-bridges FastAPI on port 8000)
cd frontend
npm install
npm run dev
```

Open **http://localhost:3000** (`npm run dev` launches the unified Next.js 16 app and manages the FastAPI backend bridge via `frontend/lib/python-bridge.ts`). To run the API server independently:

```bash
uvicorn server:app --host 127.0.0.1 --port 8000
```

---

## Configure .env

By default `MOCK_MODE=true` runs everything offline. For live AI, set `MOCK_MODE=false` and add a free key from [Groq](https://console.groq.com/keys) or [Google AI Studio](https://aistudio.google.com/apikey):

```ini
MOCK_MODE=false
GROQ_API_KEYS=gsk_your_key
GEMINI_API_KEYS=AIza_your_key
```

| Variable | Purpose | Fallback if unset |
|---|---|---|
| `GROQ_API_KEYS` | Primary cloud LLM & Whisper STT (comma-separated pool) | Skipped |
| `GEMINI_API_KEYS` | Secondary cloud LLM & Gemini TTS | Skipped |
| `OLLAMA_BASE_URL`, `OLLAMA_MODEL` | Local LLM (`ollama pull llama3.2:3b`) | Skipped |
| `ELEVENLABS_API_KEY` | Voice synthesis | Gemini TTS → `pyttsx3` → Browser Speech |
| `LOCAL_STT_MODEL` | Offline speech-to-text (`faster-whisper`) | Cloud STT → Typed input |
| `SUPABASE_DB_URL` / `DATABASE_URL` | Background PostgreSQL telemetry sync | Local SQLite only |
| `SMTP_EMAIL`, `SMTP_APP_PASSWORD` | Verification codes & org welcome emails | Written to `data/.mail_outbox.log` |

---

## Working offline

<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/layer3-dark.svg">
    <img alt="A request tries Groq, then Gemini, then a local Ollama, then built-in answers" src=".github/assets/layer3-light.svg" width="100%">
  </picture>
</div>

| Tier | Fallback Order |
|---|---|
| **AI Text** | Groq → Gemini → Ollama (local) → Built-in `data/` responses |
| **Voice Out** | ElevenLabs → Gemini TTS → `pyttsx3` (local) → Browser Web Speech |
| **Voice In** | Groq Whisper → Gemini → `faster-whisper` (local) → Typed input |

Optional local voice/STT setup:

```bash
pip install -r requirements-offline.txt
ollama pull llama3.2:3b
python -m scripts.offline_setup
```

---

## Architecture

```mermaid
flowchart LR
    subgraph UI["Next.js 16 App (frontend/)"]
        F["App Router Pages<br/>Candidate · Org · Docs · Ops"]
    end
    subgraph API["FastAPI Layer (server*.py)"]
        S["server · server_auth<br/>server_org · server_features · server_ops"]
    end
    subgraph Core["Application Core (piq/)"]
        P["services · journey"]
        G["LangGraph critic loop<br/>generate → verify → retry"]
        L["llm<br/>Pydantic validation · repair"]
    end
    subgraph Agents["agents/"]
        A["resume parser · planner<br/>critic quiz · voice · rubric"]
    end
    subgraph Routers["core/"]
        R["AI router (Groq → Gemini → Ollama → built-in)"]
        SP["Speech router (ElevenLabs → Gemini → local → browser)"]
        PL["Preloader (background next steps)"]
    end
    subgraph Data["Storage"]
        DB[("SQLite<br/>app data")]
        T[("SQLite + PostgreSQL<br/>telemetry")]
    end
    F --> S --> P
    P --> A
    P --> PL --> A
    P --> G --> L --> R
    A --> L
    A --> SP
    P --> DB
    P --> T
```

| Layer | Stack |
|---|---|
| **Frontend** | Next.js 16 (App Router, React 18, Tailwind CSS, Motion, Lucide Icons) |
| **Backend** | FastAPI + Uvicorn, Pydantic v2 |
| **Agents** | LangGraph (`generate → verify → retry` critic loop) |
| **Storage** | SQLite (primary) + optional PostgreSQL / Supabase telemetry sync |

---

## For developers

```
frontend/           Next.js 16 web application & API proxy bridge
server.py           FastAPI entrypoint over piq.services
server_auth.py      HttpOnly cookie auth, 9-digit codes, device tracking, rate limits
server_org.py       Organization admin portal & cohort analytics
server_features.py  Scanner, Roadmap, Projects, Proctoring & Results endpoints
server_ops.py       Developer Ops Center (DEV_SECRET protected)
piq/                Core domain logic: services, journey, accounts, orgs, LLM gateway
agents/             LangGraph agents: resume, planner, critic quiz, voice, rubric
core/               Routers: AI, speech, transcription, preloader, mail, proctoring
database/           Telemetry persistence (SQLite + optional PostgreSQL)
data/               Catalog, role skills, degrees, interview tracks, MCQ bank
scripts/            Seeding, model checks, offline setup, CI verification
e2e/                End-to-end & unit test harness
```

Run CI checks locally before opening a PR:

```bash
ruff format --check .
ruff check .
python -m scripts.ci_check
cd frontend && npm run typecheck && npm run build
```

---

## Deployment

- **Backend (`server.py`):** Deploy via `render.yaml` (Docker, health check at `/api/health`). Set `AUTH_PEPPER`, `APP_URL`, and `GROQ_API_KEYS` / `GEMINI_API_KEYS`.
- **Frontend (`frontend/`):** Deploy to Vercel with Root Directory set to `frontend` and `API_ORIGIN` pointing to your Render backend URL.

---

## Privacy, Legal & Licenses

Skill Scout Nexus is a free, non-commercial, open-source academic project (`/privacy`, `/terms`, `/cookies`). All original artwork (`.github/assets/`), self-hosted OFL 1.1 fonts, and MIT/BSD/Apache-2.0/LGPL dependencies are used per their respective licenses.

<div align="center">
<br>
<sub>Built with Next.js 16, FastAPI, LangGraph & Pydantic · <a href="https://github.com/prajwalparish-git/Skill-Scout-Nexus">github.com/prajwalparish-git/Skill-Scout-Nexus</a></sub>
</div>
