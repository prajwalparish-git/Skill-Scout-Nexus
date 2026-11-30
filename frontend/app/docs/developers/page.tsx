import type { Metadata } from "next";
import { Callout } from "@/components/docs/Callout";
import { CodeBlock } from "@/components/docs/CodeBlock";
import {
  DocHeader,
  DocSection,
  DocSubSection,
  MethodBadge,
  SpecTable,
  StepList,
} from "@/components/docs/DocsPrimitives";

export const metadata: Metadata = {
  title: "Developers Guide",
  description:
    "Unified Next.js 16 + Python FastAPI bridge architecture, local single-server setup, environment variables, API contracts, security, AI cascades, and CI verification.",
};

export default function DevelopersDocsPage() {
  return (
    <>
      <DocHeader
        eyebrow="Engineering & Architecture"
        title="Developers Guide"
        lead="Deep technical reference for running, extending, and verifying Skill Scout Nexus on a unified Next.js 16 single-server runtime."
        badges={["Node 24", "Python 3.13", "Next.js 16.4", "FastAPI + LangGraph", "SQLite + Postgres Sync"]}
      />

      <DocSection
        id="architecture-bridge"
        title="Architecture & Python bridge"
        subtitle="How Next.js Route Handlers and the internal FastAPI loopback worker operate inside a single process tree."
      >
        <p>
          Skill Scout Nexus uses a hybrid server architecture rooted in <code>frontend/</code> so
          every browser request hits a single origin on port <code>3000</code>:
        </p>
        <ul>
          <li>
            <strong>Static-data Next.js Route Handlers:</strong> <code>GET /api/health</code>,{" "}
            <code>GET /api/catalog</code>, <code>GET /api/library</code>, and{" "}
            <code>GET /api/roles-for-degree</code> execute natively in server-side TypeScript,
            reading JSON catalogs directly from <code>data/</code> with minimal latency.
          </li>
          <li>
            <strong>Managed Python Loopback Bridge (<code>frontend/lib/python-bridge.ts</code>):</strong>{" "}
            The catch-all handler <code>frontend/app/api/[...path]/route.ts</code> lazily spawns an
            internal Python FastAPI worker (<code>server.py</code> bound to an ephemeral loopback port
            on <code>127.0.0.1</code>) on the first stateful API call, keeping it alive across
            requests without requiring a separate terminal.
          </li>
          <li>
            <strong>Transparent Header, Body &amp; Stream Relay:</strong> The catch-all proxy forwards
            HTTP methods, request headers, cookies, JSON bodies, <code>multipart/form-data</code>{" "}
            file uploads (resumes &amp; certificates), binary PDF/<code>.ics</code> responses,{" "}
            <code>Set-Cookie</code> headers, and Server-Sent Events (<code>text/event-stream</code>)
            verbatim.
          </li>
          <li>
            <strong>Remote Worker Override:</strong> Setting <code>EXTERNAL_API_ORIGIN</code>{" "}
            bypasses local spawning and proxies <code>/api/[...path]</code> to an externally
            hosted FastAPI instance (for split container topologies).
          </li>
          <li>
            <strong>Dual Storage Model:</strong> Primary user accounts, sessions, profiles,
            resumes, projects, quizzes, interviews, and organizations live in local SQLite (
            <code>DB_PATH</code>, default <code>./data/placementiq.db</code>). Cohort telemetry is
            written to <code>TELEMETRY_DB_PATH</code> (<code>./data/placement_nexus.db</code>) and,
            when <code>DATABASE_URL</code> or <code>SUPABASE_DB_URL</code> is configured, synced
            asynchronously to PostgreSQL (telemetry only—credentials and sessions never leave
            SQLite).
          </li>
        </ul>

        <CodeBlock
          language="text"
          filename="Request flow"
          code={`Browser (:3000)
  ├── /                       -> Next.js App Router (Public pages & /docs)
  ├── /dashboard, /org, ...   -> Next.js App Router (Middleware cookie gate)
  ├── /api/health|catalog|library|roles-for-degree
  │                           -> Next.js TypeScript Route Handlers -> data/*.json
  └── /api/[...path]          -> frontend/lib/python-bridge.ts
                                   ├── default: auto-spawned 127.0.0.1:<port> (server.py)
                                   └── optional: EXTERNAL_API_ORIGIN`}
        />
      </DocSection>

      <DocSection
        id="prerequisites-setup"
        title="Prerequisites & local setup"
        subtitle="Verified CI runtime versions and single-command local startup."
      >
        <p>
          The repository root does not have a root <code>package.json</code>—the Node.js
          application lives inside <code>frontend/</code>, while Python dependencies live at the
          repository root.
        </p>
        <SpecTable
          caption="Runtime prerequisites"
          headers={["Tool", "Target Version", "Purpose"]}
          rows={[
            [<code>Node.js</code>, <code>24.x</code>, "Runs Next.js 16.4.6, TypeScript 5.9, Tailwind CSS 3.4"],
            [<code>Python</code>, <code>3.13</code>, "Runs FastAPI worker, LangGraph critic, pypdf/fpdf2, SQLite/SQLAlchemy"],
            [<code>Ollama</code>, "Optional", "Local LLM runtime (e.g. ollama pull llama3.2:3b) when testing offline live AI"],
          ]}
        />

        <StepList
          steps={[
            {
              title: "Create Python virtual environment & install backend dependencies",
              body: (
                <CodeBlock
                  language="bash"
                  filename="Backend setup (repo root)"
                  code={`python -m venv .venv
# Windows PowerShell: .venv\\Scripts\\Activate.ps1
# macOS / Linux:      source .venv/bin/activate
pip install -r requirements.txt
pip install -r requirements-dev.txt
# Optional local TTS/STT (pyttsx3 + faster-whisper):
# pip install -r requirements-offline.txt`}
                />
              ),
            },
            {
              title: "Configure environment files without secrets",
              body: (
                <>
                  Copy <code>.env.example</code> to <code>.env</code> at the repository root (and
                  optionally <code>frontend/.env.example</code> to <code>frontend/.env.local</code>
                  ). By default, <code>MOCK_MODE=true</code> and <code>LOCAL_MODE=auto</code> let
                  every page run with zero external keys.
                </>
              ),
            },
            {
              title: "Install frontend packages & start the single server",
              body: (
                <CodeBlock
                  language="bash"
                  filename="Single-server development & production"
                  code={`cd frontend
npm ci

# Development (hot reload on http://localhost:3000 + managed Python worker)
npm run dev

# Production build & start
npm run build
npm run start`}
                />
              ),
            },
          ]}
        />
      </DocSection>

      <DocSection
        id="environment-variables"
        title="Environment variables"
        subtitle="All configuration keys read by piq/config.py, server*.py, and Next.js. Values are never committed."
      >
        <Callout variant="security" title="Never commit real secrets">
          <p>
            Only key names, defaults, and purposes are documented below. Store real API keys,
            <code>AUTH_PEPPER</code>, <code>DEV_SECRET</code>, and database URLs in untracked{" "}
            <code>.env</code> files or secret managers. When <code>MOCK_MODE=false</code>,
            configuring a provider key/URL without its model variable raises{" "}
            <code>ConfigError</code> at startup.
          </p>
        </Callout>

        <DocSubSection title="AI routing, caching & critic">
          <SpecTable
            caption="AI routing environment variables"
            headers={["Variable", "Default / Example", "Purpose"]}
            rows={[
              [<code key="ap">AI_PROVIDERS</code>, <code key="ap-v">groq,gemini,ollama</code>, "Ordered LLM provider cascade precedence"],
              [<code key="mm">MOCK_MODE</code>, <span key="mm-v"><code>true</code> / <code>false</code></span>, "Deterministic local mock responses (piq/mock.py) when true; live providers when false"],
              [<code key="ac">AI_CACHE</code>, <code key="ac-v">true</code>, "Enables prompt-hash cache (500 entries, 7d TTL) for planner, critic, evaluator"],
              [<code key="acp">AI_CACHE_PATH</code>, <code key="acp-v">./data/.ai_cache.json</code>, "Filesystem location of AI response cache"],
              [<code key="aof">AI_OFFLINE_FALLBACK</code>, <code key="aof-v">true</code>, "Falls back to deterministic answers from data/ when all providers fail; set false in eval runs"],
              [<code key="mcr">MAX_CRITIC_RETRIES</code>, <code key="mcr-v">2</code>, "Maximum generate → verify retry loops in LangGraph critic (piq/graph.py)"],
              [<code key="pre">PRELOAD</code>, <code key="pre-v">true</code>, "Server-level gate for background post-resume preloading (students must still opt in)"],
              [<code key="pcd">PRELOAD_CACHE_DIR</code>, <code key="pcd-v">./data/.preload_cache</code>, "Directory for speculative preloaded artifacts"],
            ]}
          />
        </DocSubSection>

        <DocSubSection title="LLM, speech & transcription providers">
          <SpecTable
            caption="LLM and voice provider environment variables"
            headers={["Variable", "Default / Example", "Purpose"]}
            rows={[
              [<code key="gk">GROQ_API_KEYS</code>, "Comma-separated keys", "Primary Groq key pool (also supports GROQ_API_KEY, GROQ_API_KEY_1/2) & Groq Whisper STT"],
              [<span key="gm"><code>GROQ_MODEL_LARGE</code> / <code>GROQ_MODEL_SMALL</code></span>, <span key="gm-v"><code>openai/gpt-oss-120b</code> / <code>20b</code></span>, "Large & fast Groq model IDs; timeout governed by GROQ_TIMEOUT_S (default 4.0s)"],
              [<code key="gemk">GEMINI_API_KEYS</code>, "Comma-separated keys", "Google Gemini key pool (also GEMINI_API_KEY) shared with Gemini TTS/STT"],
              [<span key="gemm"><code>GEMINI_MODEL</code> / <code>GEMINI_TIMEOUT_S</code></span>, <span key="gemm-v"><code>gemini-3.8-flash</code> / <code>5.0</code></span>, "Gemini text model and request timeout in seconds"],
              [<span key="oll"><code>OLLAMA_BASE_URL</code> / <code>OLLAMA_MODEL</code></span>, <span key="oll-v"><code>http://localhost:11434</code> / <code>llama3.2:3b</code></span>, "Local Ollama server (blank skips); context OLLAMA_NUM_CTX (2048) & OLLAMA_NUM_PREDICT (512)"],
              [<code key="el">ELEVENLABS_API_KEY</code>, "Optional", "Tier 1 neural TTS paired with ELEVENLABS_VOICE_ID and ELEVENLABS_MODEL"],
              [<span key="gtts"><code>GEMINI_TTS_MODEL</code> / <code>GEMINI_TTS_FALLBACK_MODEL</code></span>, <span key="gtts-v"><code>gemini-3.8-flash-tts</code> / <code>lite-tts</code></span>, "Tier 2 PCM→WAV speech synthesis with GEMINI_TTS_VOICE (Kore) and GEMINI_TTS_TIMEOUT_S (12.0s in .env.example; 4.5s code fallback)"],
              [<span key="stt"><code>LOCAL_STT_MODEL</code> / <code>AUDIO_CACHE_DIR</code></span>, <span key="stt-v"><code>base.en</code> / <code>./data/.audio_cache</code></span>, "Local faster-whisper CPU int8 STT model (blank disables) and cached audio clips"],
            ]}
          />
        </DocSubSection>

        <DocSubSection title="Auth, email, storage & bridge">
          <SpecTable
            caption="Security, email, storage, and bridge environment variables"
            headers={["Variable", "Default / Example", "Purpose"]}
            rows={[
              [<code key="pep">AUTH_PEPPER</code>, "Random 32+ chars", "HMAC-SHA256 secret mixed into PBKDF2 password hashes and step tokens; rotating invalidates existing hashes"],
              [<code key="lm">LOCAL_MODE</code>, <span key="lm-v"><code>auto</code> | <code>true</code> | <code>false</code></span>, "Auto enables single-student password-only mode when SMTP & cloud DB are unset; must be false in production"],
              [<code key="cs">COOKIE_SECURE</code>, "Unset (auto) / true", "Forces Secure cookie attribute; defaults to X-Forwarded-Proto == https"],
              [<code key="ds">DEV_SECRET</code>, "Empty (disabled)", "Unlocks /ops telemetry console via ssn_ops cookie"],
              [<span key="smtp"><code>SMTP_EMAIL</code> / <code>SMTP_APP_PASSWORD</code></span>, "Optional", "Outbound SMTP credentials via SMTP_HOST (smtp.gmail.com) & SMTP_PORT (587 STARTTLS / 465 SSL)"],
              [<code key="mail">MAIL_OUTBOX_PATH</code>, <code key="mail-v">./data/.mail_outbox.log</code>, "Local file log capturing verification codes & plan emails when SMTP is unset"],
              [<span key="app"><code>APP_URL</code> / <code>SUPPORT_EMAIL</code></span>, <code key="app-v">http://localhost:3000</code>, "Base URL and footer support contact embedded in transactional emails"],
              [<span key="db"><code>DB_PATH</code> / <code>TELEMETRY_DB_PATH</code></span>, <span key="db-v"><code>./data/placementiq.db</code> / <code>placement_nexus.db</code></span>, "Primary operational SQLite DB and local cohort telemetry SQLite DB"],
              [<span key="dbu"><code>DATABASE_URL</code> / <code>SUPABASE_DB_URL</code></span>, "Optional Postgres URL", "Async telemetry write-through target (DATABASE_URL takes precedence); never stores passwords or sessions"],
              [<code key="ext">EXTERNAL_API_ORIGIN</code>, "Unset (loopback)", "Points /api/[...path] to a remote FastAPI server instead of auto-spawning server.py"],
              [<code key="fo">FRONTEND_ORIGINS</code>, <code key="fo-v">http://localhost:3000,http://127.0.0.1:3000</code>, "Allowed CORS origins in server.py (wildcards stripped)"],
              [<span key="piq"><code>PIQ_DOTENV</code> / <code>PIQ_RAISE_ERRORS</code></span>, "Test isolation flags", "Used by scripts/ci_check.py to isolate environment loading and surface strict errors"],
            ]}
          />
        </DocSubSection>
      </DocSection>

      <DocSection
        id="directory-layout"
        title="Directory layout"
        subtitle="Separation between the Next.js 16 frontend, Python FastAPI workers, AI agents, and catalog/SQLite data."
      >
        <CodeBlock
          language="text"
          filename="Repository structure"
          code={`Mini-Project/
├── frontend/                   # Unified Next.js 16 App Router application
│   ├── app/
│   │   ├── api/                # Static TS handlers + [...path] Python bridge proxy
│   │   ├── docs/               # Public documentation (/docs, /developers, /organizations, /students)
│   │   ├── login/              # Unified Student + Org Admin sign-in & registration
│   │   ├── org/                # Protected 4-tab Organization Admin portal
│   │   ├── dashboard/, scanner/, resume-builder/, projects/, plan/, quiz/, interview/, results/, settings/
│   │   ├── globals.css         # RGB-triple light/dark tokens & component utility classes
│   │   └── layout.tsx          # Self-hosted fonts (Bricolage, Atkinson, JetBrains Mono) + providers
│   ├── components/             # site/, home/, docs/, org/, plan/, proctor/, Shell.tsx
│   ├── lib/                    # api.ts, candidate.tsx, site.ts, python-bridge.ts
│   ├── middleware.ts           # Cookie-based route protection (keeps / and /docs public)
│   └── package.json            # Node 24 scripts: dev, build, start, typecheck
├── server.py                   # Core FastAPI app (health, catalog, quiz, plan, dashboard, interview, resume)
├── server_auth.py              # Student auth, sessions, recovery & settings endpoints
├── server_org.py               # Organization auth, cohort analytics, CSV provisioning & shortlist PDFs
├── server_features.py          # Extended student endpoints (scanner, projects, certificates, critic, voice, results)
├── server_ops.py               # /api/ops/overview diagnostics gated by ssn_ops
├── piq/                        # Domain logic: config.py, schema.sql, accounts.py, orgs.py, org_insights.py, graph.py, llm.py
├── agents/                     # Specialized AI agents (resume parser, planner, quiz/critic, voice interview, rubric evaluator)
├── core/                       # Infrastructure: auth.py, ai_router.py, speech_router.py, transcribe_router.py, org_provisioning.py
├── database/                   # connection.py (SQLite telemetry + async PostgreSQL sync)
├── data/                       # Static JSON/CSV banks, sample resumes & local SQLite *.db files
└── scripts/ci_check.py         # Automated backend smoke & contract verification`}
        />
      </DocSection>

      <DocSection
        id="api-reference"
        title="REST & SSE API reference"
        subtitle="Core endpoints exposed at /api/* through Next.js Route Handlers and the Python FastAPI bridge."
      >
        <SpecTable
          caption="API endpoint contracts"
          headers={["Method", "Endpoint", "Handler / Summary"]}
          rows={[
            [<MethodBadge key="m1" method="GET" />, <code>/api/health</code>, "Next.js TS route reporting runtime status, question bank count, and Python bridge state"],
            [<MethodBadge key="m2" method="GET" />, <code>/api/catalog</code>, "Next.js TS route returning 12 career domains, degrees, statuses, and topic banks"],
            [<MethodBadge key="m3" method="GET" />, <code>/api/library</code>, "Next.js TS route returning curated textbooks and GitHub repositories"],
            [<MethodBadge key="m4" method="GET" />, <code>/api/roles-for-degree</code>, "Maps degree code, specialization, and completion status to eligible roles (Now vs On completion)"],
            [<MethodBadge key="m5" method="ALL" />, <code>/api/auth/*</code>, "Signup, login, 9-digit verification, resend, password recovery, session revocation, target-role, account delete"],
            [<MethodBadge key="m6" method="POST" />, <code>/api/scanner/*</code>, "Multipart PDF/DOCX/TXT (<=5 MB) or sample resume scan returning match %, readiness & skill gaps"],
            [<MethodBadge key="m7" method="GET" />, <code>/api/dashboard/&#123;id&#125;</code>, "Profile, readiness history, streak, topic mastery, 12-week heatmap & recent sessions"],
            [<MethodBadge key="m8" method="POST" />, <code>/api/resume/*</code>, "Debounced ATS audit, XYZ bullet polisher, GitHub import, PDF build, save/versions/diff & /api/certificates*"],
            [<MethodBadge key="m9" method="ALL" />, <code>/api/projects*</code>, "Computing-domain repository CRUD, GitHub import + viva questions, work logs & heatmap data"],
            [<MethodBadge key="m10" method="ALL" />, <code>/api/plan/&#123;id&#125;/*</code>, "Weekly plan generation, day completion, .ics download, email delivery & /api/roadmap/* 7-day tasks"],
            [<MethodBadge key="m11" method="GET" />, <code>/api/quiz</code>, "Question bank fetch, /api/quiz/submit, /api/quiz/multi*, /api/quiz/critic*, and /api/proctor/* breach logging"],
            [<MethodBadge key="m12" method="SSE" />, <code>/api/interview/turn</code>, "Streams step, result, and error events for written interviews; paired with /api/interview/voice* & /skip"],
            [<MethodBadge key="m13" method="GET" />, <code>/api/results/&#123;id&#125;</code>, "Aggregated 5-tab quiz, written/voice interview, proctoring, critic & benchmark scorecard"],
            [<MethodBadge key="m14" method="ALL" />, <code>/api/org/*</code>, "Org admin auth (ssn_org_session), overview analytics, CSV preview/provision, 360° profile/PDF, shortlist PDF"],
            [<MethodBadge key="m15" method="GET" />, <code>/api/ops/overview</code>, "Protected runtime & key-pool diagnostics gated by ssn_ops cookie"],
          ]}
        />
      </DocSection>

      <DocSection
        id="auth-cookies"
        title="Cookies, auth & security"
        subtitle="Cryptographic hashing, HttpOnly cookie lifecycle, verification codes, and brute-force lockouts."
      >
        <SpecTable
          caption="Session and device cookies"
          headers={["Cookie", "TTL", "Flags", "Purpose"]}
          rows={[
            [<code>ssn_session</code>, "7 days (604,800s)", "HttpOnly, SameSite=Lax, Path=/", "Authenticated student session bound to SQLite sessions table"],
            [<code>ssn_device</code>, "400 days", "HttpOnly, SameSite=Lax, Path=/", "Recognized device token for new-device login alerts"],
            [<code>ssn_org_session</code>, "7 days", "HttpOnly, SameSite=Lax, Path=/", "Organization admin session backed by admin_sessions table"],
            [<code>ssn_ops</code>, "12 hours", "HttpOnly, SameSite=Lax, Path=/", "Ops diagnostics session unlocked via DEV_SECRET"],
          ]}
        />
        <ul>
          <li>
            <strong>Password hashing:</strong> <code>pbkdf2_sha256$600000$&lt;salt&gt;$&lt;hash&gt;</code>{" "}
            using 600,000 PBKDF2-SHA256 iterations, 16-byte random salts, optional HMAC-SHA256{" "}
            <code>AUTH_PEPPER</code> mixing, constant-time <code>hmac.compare_digest</code>, and
            dummy hash work on unknown accounts to mitigate timing side-channels.
          </li>
          <li>
            <strong>Password policy:</strong> 8–128 characters, must contain both letters and
            digits, and cannot contain the username or email local-part.
          </li>
          <li>
            <strong>9-digit verification codes:</strong> Formatted <code>XXX-XXX-XXX</code>{" "}
            (<code>100000000</code>–<code>999999999</code>) and stored as salted SHA-256 hashes.
            Standard signup/login/recovery codes expire in <strong>10 minutes</strong> (max 5
            attempts, 30s resend cooldown); org-provisioned welcome codes carry a{" "}
            <strong>7-day TTL</strong>.
          </li>
          <li>
            <strong>Throttling &amp; lockouts:</strong> Auth endpoints enforce an IP throttle of 30
            requests per 600 seconds. Five consecutive password or verification-code failures lock
            the account for <strong>15 minutes</strong>; 3+ consecutive failures also trigger
            mandatory email-code step-up at login.
          </li>
        </ul>
      </DocSection>

      <DocSection
        id="ai-speech-pipelines"
        title="AI, TTS/STT & LangGraph critic"
        subtitle="Resilient provider cascades, schema repair, circuit breakers, and multi-tier voice pipelines."
      >
        <ul>
          <li>
            <strong>Text AI Cascade:</strong> Prompt-hash cache (<code>core/ai_cache.py</code>, 500
            entries, 7d TTL) → <code>GroqProvider</code> (4s timeout) → <code>Gemini</code> (5s
            timeout) → <code>Ollama</code> (200ms TCP ping, 1s <code>/api/tags</code> probe, 180s
            inference) → <code>piq/offline.py</code> deterministic fallback. Two consecutive errors
            trip a provider circuit breaker (60s cooldown, or 3,600s for retired models/refused
            keys).
          </li>
          <li>
            <strong>Structured Output &amp; LangGraph Critic:</strong> <code>piq/llm.py</code>{" "}
            enforces JSON schema prompts, validates responses with Pydantic, performs 1 automatic
            repair pass on malformed JSON, and logs latency/tokens to <code>agent_logs</code>. The
            LangGraph critic graph (<code>piq/graph.py</code>) loops{" "}
            <code>START → generate → verify → (retry | END)</code> up to{" "}
            <code>MAX_CRITIC_RETRIES</code> (default <code>2</code>).
          </li>
          <li>
            <strong>4-Tier Voice TTS Cascade (<code>core/speech_router.py</code>):</strong>{" "}
            <code>data/.audio_cache/</code> → ElevenLabs (MP3, 2.5s timeout) → Gemini TTS (24kHz
            PCM wrapped as WAV, primary then fallback model) → local <code>pyttsx3</code> (160 WPM
            WAV, 2s timeout) → Browser <code>window.speechSynthesis</code> (<code>en-IN</code>).
          </li>
          <li>
            <strong>4-Tier Voice STT Cascade (<code>core/transcribe_router.py</code>):</strong>{" "}
            Browser continuous <code>SpeechRecognition</code> (<code>en-IN</code>) with server
            cascade fallback: Groq <code>whisper-large-v3</code> → Gemini multimodal audio → local{" "}
            <code>faster-whisper</code> (<code>LOCAL_STT_MODEL</code>, CPU <code>int8</code>) →
            manual text input.
          </li>
        </ul>
      </DocSection>

      <DocSection
        id="verification-ci"
        title="Verification & CI checks"
        subtitle="Commands executed in .github/workflows/ci.yml to validate types, production bundle, Python lint, and backend contracts."
      >
        <CodeBlock
          language="bash"
          filename="Verification suite"
          code={`# 1. Frontend TypeScript & production Next.js build
cd frontend
npm run typecheck
npm run build

# 2. Backend formatting, linting & contract smoke checks (from repo root)
cd ..
ruff format --check .
ruff check .
python -m scripts.ci_check`}
        />
      </DocSection>
    </>
  );
}
