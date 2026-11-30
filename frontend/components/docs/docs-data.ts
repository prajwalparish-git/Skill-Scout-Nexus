export type DocAudience = "overview" | "developers" | "organizations" | "students";

export interface DocSectionMeta {
  id: string;
  label: string;
  summary: string;
  keywords: string[];
}

export interface DocGuide {
  slug: string;
  href: string;
  title: string;
  shortTitle: string;
  audience: DocAudience;
  eyebrow: string;
  badge: string;
  description: string;
  sections: DocSectionMeta[];
}

export const DOC_GUIDES: DocGuide[] = [
  {
    slug: "overview",
    href: "/docs",
    title: "Skill Scout Nexus Documentation",
    shortTitle: "Overview",
    audience: "overview",
    eyebrow: "Documentation Hub",
    badge: "Start here",
    description:
      "Unified Next.js 16 single-server architecture, deployment runbooks, and complete feature guides for developers, campus/L&D organizations, and individual students.",
    sections: [
      {
        id: "platform-overview",
        label: "Platform overview",
        summary: "End-to-end career readiness across 12 domains, AI critic verification, and rubric scoring.",
        keywords: ["overview", "domains", "readiness", "resume", "quiz", "interview", "plan"],
      },
      {
        id: "single-server-architecture",
        label: "Single-server architecture",
        summary: "Next.js 16 App Router on port 3000 with static TypeScript APIs and an auto-managed Python loopback bridge.",
        keywords: ["nextjs", "fastapi", "python-bridge", "single-server", "sqlite", "port 3000"],
      },
      {
        id: "choose-your-guide",
        label: "Choose your guide",
        summary: "Dedicated documentation tracks for Developers, Organizations, and Individual Students.",
        keywords: ["developers", "organizations", "students", "audiences"],
      },
      {
        id: "quick-start-paths",
        label: "Quick-start paths",
        summary: "Fastest paths to boot locally, provision an institution cohort, or start preparing as a student.",
        keywords: ["quick start", "npm run dev", "login", "csv", "scanner"],
      },
      {
        id: "route-map",
        label: "Public & protected routes",
        summary: "Middleware cookie gates separating public marketing/docs routes from authenticated student, org, and ops portals.",
        keywords: ["middleware", "public", "protected", "ssn_session", "ssn_org_session", "ssn_ops"],
      },
    ],
  },
  {
    slug: "developers",
    href: "/docs/developers",
    title: "Developers Guide",
    shortTitle: "Developers",
    audience: "developers",
    eyebrow: "Engineering & Architecture",
    badge: "Next.js 16 + FastAPI",
    description:
      "Single-server runtime internals, internal Python loopback bridge, environment variable specification, directory layout, REST/SSE contracts, HttpOnly cookie security, AI/voice cascades, and CI verification.",
    sections: [
      {
        id: "architecture-bridge",
        label: "Architecture & Python bridge",
        summary: "Static TypeScript route handlers paired with the lazy loopback FastAPI worker via frontend/lib/python-bridge.ts.",
        keywords: ["python-bridge.ts", "server.py", "EXTERNAL_API_ORIGIN", "sqlite", "postgres", "catch-all"],
      },
      {
        id: "prerequisites-setup",
        label: "Prerequisites & local setup",
        summary: "Node 24, Python 3.13, virtual environment setup, and single-command local startup from frontend/.",
        keywords: ["node 24", "python 3.13", "npm run dev", "npm run build", "npm run start", "venv", "requirements"],
      },
      {
        id: "environment-variables",
        label: "Environment variables",
        summary: "Complete reference of AI routing, LLM keys, TTS/STT, SMTP/auth security, and storage environment keys.",
        keywords: ["AI_PROVIDERS", "MOCK_MODE", "AI_OFFLINE_FALLBACK", "AUTH_PEPPER", "LOCAL_MODE", "DB_PATH", "DATABASE_URL"],
      },
      {
        id: "directory-layout",
        label: "Directory layout",
        summary: "Repository structure across frontend/, Python FastAPI servers, piq/, agents/, core/, database/, and data/.",
        keywords: ["frontend/app", "frontend/components", "piq", "agents", "core", "database", "data"],
      },
      {
        id: "api-reference",
        label: "REST & SSE API reference",
        summary: "Health, catalog, auth, student workspace, resume, quiz, SSE interview, results, ops, and organization endpoints.",
        keywords: ["endpoints", "api", "sse", "streaming", "health", "catalog", "quiz", "interview", "org"],
      },
      {
        id: "auth-cookies",
        label: "Cookies, auth & security",
        summary: "HttpOnly ssn_* cookies, PBKDF2-SHA256 600k rounds with AUTH_PEPPER, 9-digit verification codes, and lockouts.",
        keywords: ["ssn_session", "ssn_device", "ssn_ops", "ssn_org_session", "pbkdf2", "lockout", "9-digit"],
      },
      {
        id: "ai-speech-pipelines",
        label: "AI, TTS/STT & LangGraph critic",
        summary: "Groq/Gemini/Ollama/Offline cascades, circuit breakers, LangGraph generate-verify loop, and 4-tier speech routing.",
        keywords: ["langgraph", "critic", "groq", "gemini", "ollama", "elevenlabs", "whisper", "pyttsx3"],
      },
      {
        id: "verification-ci",
        label: "Verification & CI checks",
        summary: "TypeScript typecheck, Next.js production build, Ruff formatting/linting, and python -m scripts.ci_check.",
        keywords: ["typecheck", "build", "ruff", "ci_check", "pytest"],
      },
    ],
  },
  {
    slug: "organizations",
    href: "/docs/organizations",
    title: "Organizations Guide",
    shortTitle: "Organizations",
    audience: "organizations",
    eyebrow: "Campuses & L&D Teams",
    badge: "Org Admin Portal",
    description:
      "Production deployment with persistent storage, Org Admin registration and verification, bulk CSV cohort provisioning, Learner Momentum Radar, 360-degree student actions, and Placement Drive shortlisting.",
    sections: [
      {
        id: "production-deployment",
        label: "Production deployment & persistence",
        summary: "Persistent /data disk mounts, production security flags, and optional async Postgres telemetry sync.",
        keywords: ["/data", "LOCAL_MODE", "MOCK_MODE", "AUTH_PEPPER", "COOKIE_SECURE", "DATABASE_URL", "postgres"],
      },
      {
        id: "org-registration",
        label: "Org Admin registration & verification",
        summary: "Creating an organization at /login?tab=org, OrganizationForm rules, 9-digit verification, and recovery.",
        keywords: ["OrganizationForm", "org_code", "9-digit", "lockout", "admin_verified", "/login?tab=org"],
      },
      {
        id: "bulk-provisioning",
        label: "Bulk CSV provisioning & Quick-Add",
        summary: "1 MB / 1,000-row CSV schema, aliases, formula-injection sanitization, one-time credentials BOM CSV, and Quick-Add.",
        keywords: ["csv", "bulk", "provisioning", "quick-add", "formula injection", "credentials", "phone", "aliases"],
      },
      {
        id: "cohort-overview",
        label: "Cohort Overview & Momentum Radar",
        summary: "Six KPIs, strict 5-stage readiness funnel, 3 tiers, 4-stage Momentum Radar, and skill-gap heatmaps.",
        keywords: ["kpi", "funnel", "tiers", "momentum radar", "heatmap", "histograms", "rubric"],
      },
      {
        id: "student-directory",
        label: "360° Student Directory & actions",
        summary: "Filtering, 19-column progress CSV, 360-degree profile tabs, credential resets, nudges, suspension, and PDFs.",
        keywords: ["directory", "360", "reset credentials", "suspend", "nudge", "reassign", "pdf", "19-column"],
      },
      {
        id: "settings-shortlist",
        label: "Settings & Placement Shortlist",
        summary: "Pass-mark configuration (70% quiz / 10/15 voice defaults), shortlist builder, top-25 executive PDF, and 12-col CSV.",
        keywords: ["pass mark", "shortlist", "executive summary", "pdf", "12-column", "70%", "10/15"],
      },
    ],
  },
  {
    slug: "students",
    href: "/docs/students",
    title: "Individual Students Guide",
    shortTitle: "Students",
    audience: "students",
    eyebrow: "Learner Walkthroughs",
    badge: "End-to-End Guide",
    description:
      "Account onboarding, 9-digit verification, domain lock vs. target role flexibility, and step-by-step tutorials across Scanner, Dashboard, ATS Resume Hub, Project Space, Study Plan, Proctored Quiz, Voice Interview, Results, and Settings.",
    sections: [
      {
        id: "getting-started",
        label: "Getting started & verification",
        summary: "Self-signup vs. org-provisioned welcome flow, 9-digit codes, LOCAL_MODE, recovery, and domain lock.",
        keywords: ["signup", "9-digit", "local_mode", "welcome", "recovery", "domain lock", "target role"],
      },
      {
        id: "scanner",
        label: "Resume Scanner (/scanner)",
        summary: "Upload PDF/DOCX/TXT up to 5 MB or test 6 sample resumes for role match %, readiness score, and skill gaps.",
        keywords: ["scanner", "pdf", "docx", "sample resumes", "consent", "readiness formula", "skill gaps"],
      },
      {
        id: "dashboard",
        label: "Student Dashboard (/dashboard)",
        summary: "Readiness ring, 12-week heatmap, weakness chart, accuracy grid, calendar quick links, and org batch percentile.",
        keywords: ["dashboard", "readiness", "heatmap", "weakness", "streak", "percentile", "telemetry"],
      },
      {
        id: "resume-builder",
        label: "ATS Resume Hub (/resume-builder)",
        summary: "Degree Role Finder, GitHub README import, What to add next, live ATS audit, XYZ bullet polisher, PDF/versions, and Certificates.",
        keywords: ["resume-builder", "ats", "degree role finder", "github", "xyz", "versions", "diff", "certificates"],
      },
      {
        id: "projects",
        label: "Project Space (/projects)",
        summary: "Computing-domain repository CRUD, GitHub import with viva questions, work logs, and 12-week activity heatmap.",
        keywords: ["projects", "code_space", "github", "viva", "work log", "heatmap"],
      },
      {
        id: "study-plan",
        label: "Study Plan & Roadmap (/plan)",
        summary: "Adaptive weekly plans, .ics/email/GCal/Keep exports, 7-day skill-gap roadmap, and Books & Field Guides.",
        keywords: ["plan", "ics", "google calendar", "google keep", "roadmap", "books", "minutes shift"],
      },
      {
        id: "quiz-arena",
        label: "Proctored Quiz Arena (/quiz)",
        summary: "Guest question bank, Multi-Topic Adaptive Quiz with difficulty mix slider, and Quick Skill Critic Quiz.",
        keywords: ["quiz", "guest", "multi-topic", "difficulty mix", "bloom", "critic quiz", "md export"],
      },
      {
        id: "mock-interview",
        label: "Written & Voice Interviews (/interview)",
        summary: "Proctored SSE Written Interview and Hands-Free Voice Interview with 5s auto-send, viva toggle, and 0–15 rubric.",
        keywords: ["interview", "written", "voice", "tts", "speechrecognition", "5s", "rubric", "viva"],
      },
      {
        id: "proctor-guard",
        label: "Browser Proctoring (<ProctorGuard>)",
        summary: "Camera/Mic/Fullscreen modal, BlazeFace & Canvas CV vision, Web Audio RMS monitor, and 3-strike force-submit.",
        keywords: ["proctor", "proctorguard", "camera", "fullscreen", "blazeface", "audio rms", "3-strike", "breach"],
      },
      {
        id: "results-scorecard",
        label: "Results Scorecard (/results)",
        summary: "Five-tab analytics scorecard covering Overview, Quizzes, Interviews, Proctoring & Critic Log, and Benchmarks.",
        keywords: ["results", "scorecard", "5 tabs", "md report", "critic log", "benchmark"],
      },
      {
        id: "account-settings",
        label: "Account Settings (/settings)",
        summary: "Preload & login-alert toggles, device session management, password updates, target role switch, and account deletion.",
        keywords: ["settings", "preload", "login alerts", "devices", "password", "target role", "delete account"],
      },
    ],
  },
];

export interface SearchHit {
  guideHref: string;
  guideTitle: string;
  badge: string;
  sectionId: string;
  sectionLabel: string;
  summary: string;
  href: string;
}

export function searchDocs(query: string): SearchHit[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const terms = q.split(/\s+/).filter(Boolean);
  const hits: SearchHit[] = [];

  for (const guide of DOC_GUIDES) {
    for (const sec of guide.sections) {
      const haystack = [
        guide.title,
        guide.shortTitle,
        guide.badge,
        sec.label,
        sec.summary,
        ...sec.keywords,
      ]
        .join(" ")
        .toLowerCase();

      if (terms.every((t) => haystack.includes(t))) {
        hits.push({
          guideHref: guide.href,
          guideTitle: guide.shortTitle,
          badge: guide.badge,
          sectionId: sec.id,
          sectionLabel: sec.label,
          summary: sec.summary,
          href: `${guide.href}#${sec.id}`,
        });
      }
    }
  }
  return hits;
}

export function normalizeDocPath(pathname: string): string {
  if (!pathname || pathname === "/") return "/";
  return pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
}

export function getGuideByPath(pathname: string): DocGuide {
  const normalized = normalizeDocPath(pathname);
  return DOC_GUIDES.find((g) => g.href === normalized) ?? DOC_GUIDES[0];
}

export function getPrevNextGuides(pathname: string): { prev: DocGuide | null; next: DocGuide | null } {
  const normalized = normalizeDocPath(pathname);
  const idx = DOC_GUIDES.findIndex((g) => g.href === normalized);
  if (idx === -1) return { prev: null, next: null };
  return {
    prev: idx > 0 ? DOC_GUIDES[idx - 1] : null,
    next: idx < DOC_GUIDES.length - 1 ? DOC_GUIDES[idx + 1] : null,
  };
}
