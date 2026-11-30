import type { Metadata } from "next";
import Link from "next/link";
import { Callout } from "@/components/docs/Callout";
import { CodeBlock } from "@/components/docs/CodeBlock";
import {
  AudienceCards,
  DocHeader,
  DocSection,
  MethodBadge,
  SpecTable,
  StepList,
} from "@/components/docs/DocsPrimitives";

export const metadata: Metadata = {
  title: { absolute: "Documentation · Skill Scout Nexus" },
  description:
    "Architecture overview, single-server runtime, and tailored guides for Developers, Organizations, and Individual Students.",
};

export default function DocsOverviewPage() {
  return (
    <>
      <DocHeader
        eyebrow="Documentation Hub"
        title="Skill Scout Nexus Docs"
        lead="Everything needed to run the unified Next.js 16 platform locally or in production, manage campus and L&D cohorts, and master every student readiness tool."
        badges={["Next.js 16 App Router", "Single-Server Runtime", "12 Career Domains", "Offline-Capable"]}
      />

      <DocSection
        id="platform-overview"
        title="Platform overview"
        subtitle="A complete, critic-checked career readiness loop across Engineering, Healthcare, Commerce, Law, Management, and Government tracks."
      >
        <p>
          Skill Scout Nexus combines resume parsing, ATS optimization, project verification,
          adaptive weekly study planning, proctored multi-topic quizzes, and written or hands-free
          voice mock interviews inside one unified Next.js 16 application.
        </p>
        <p>
          Every readiness score combines three weighted signals: <strong>30% Resume Match</strong>,{" "}
          <strong>40% Quiz Performance</strong>, and <strong>30% Mock Interview Rubric</strong>.
          AI-generated study plans, quiz questions, and interview prompts pass through a{" "}
          <strong>LangGraph Critic</strong> loop (<code>generate → verify</code>) before reaching
          the learner, and deterministic mock/offline fallbacks ensure every workflow operates even
          without external API keys.
        </p>
      </DocSection>

      <DocSection
        id="single-server-architecture"
        title="Single-server architecture"
        subtitle="One Node.js entry point on port 3000 orchestrates both the React frontend and the internal Python FastAPI worker."
      >
        <p>
          You no longer need multiple terminals to start the application. Running{" "}
          <code>npm run dev</code> or <code>npm run start</code> inside <code>frontend/</code>{" "}
          starts the Next.js 16 App Router server on <code>http://localhost:3000</code>:
        </p>
        <ul>
          <li>
            <strong>Static-data TypeScript routes</strong> (<code>/api/health</code>,{" "}
            <code>/api/catalog</code>, <code>/api/library</code>,{" "}
            <code>/api/roles-for-degree</code>) execute directly in Next.js Route Handlers over{" "}
            <code>data/*.json</code>.
          </li>
          <li>
            <strong>Managed Python bridge</strong> (<code>frontend/lib/python-bridge.ts</code> via{" "}
            <code>frontend/app/api/[...path]/route.ts</code>) lazily spawns and monitors an internal
            loopback FastAPI worker (<code>server.py</code> on <code>127.0.0.1</code>) for SQLite
            auth, PDF/DOCX parsing, LangGraph agents, speech routing, and organization analytics—or
            proxies to <code>EXTERNAL_API_ORIGIN</code> when deployed separately.
          </li>
          <li>
            <strong>Browser-native proctoring & voice</strong> run directly in React via{" "}
            <code>@mediapipe/tasks-vision</code> BlazeFace (with Canvas CV fallback), Web Audio{" "}
            <code>AnalyserNode</code> RMS monitoring, and browser <code>SpeechRecognition</code>.
          </li>
        </ul>

        <CodeBlock
          language="bash"
          filename="Single-server launch"
          code={`cd frontend
npm run dev
# Open http://localhost:3000 — API routes and Python worker start automatically`}
        />
      </DocSection>

      <DocSection
        id="choose-your-guide"
        title="Choose your guide"
        subtitle="Select the handbook tailored to your role on the platform."
      >
        <AudienceCards />
      </DocSection>

      <DocSection
        id="quick-start-paths"
        title="Quick-start paths"
        subtitle="Jump directly into the most common workflows."
      >
        <StepList
          steps={[
            {
              title: "Developers: Boot locally in mock mode",
              body: (
                <>
                  Install Node 24 dependencies in <code>frontend/</code> and Python 3.13 packages
                  from <code>requirements.txt</code>, keep <code>MOCK_MODE=true</code> in your
                  local <code>.env</code>, and launch <code>npm run dev</code>.{" "}
                  <Link href="/docs/developers#prerequisites-setup" className="text-primary-ink underline underline-offset-2">
                    See setup commands
                  </Link>
                  .
                </>
              ),
            },
            {
              title: "Organizations: Register an institution & upload a cohort CSV",
              body: (
                <>
                  Visit <code>/login?tab=org</code>, create and verify your organization using the
                  9-digit code, upload up to 1,000 students in a single CSV, and export one-time
                  onboarding credentials.{" "}
                  <Link href="/docs/organizations#org-registration" className="text-primary-ink underline underline-offset-2">
                    See org workflow
                  </Link>
                  .
                </>
              ),
            },
            {
              title: "Students: Scan a resume & build your 7-day roadmap",
              body: (
                <>
                  Sign up (or sign in with your org welcome credentials), open{" "}
                  <code>/scanner</code> to upload a PDF/DOCX/TXT or sample resume, inspect missing
                  skills, and generate a personalized 7-day study roadmap in <code>/plan</code>.{" "}
                  <Link href="/docs/students#scanner" className="text-primary-ink underline underline-offset-2">
                    See student tutorials
                  </Link>
                  .
                </>
              ),
            },
          ]}
        />
      </DocSection>

      <DocSection
        id="route-map"
        title="Public & protected routes"
        subtitle="Middleware enforces HttpOnly session cookies while keeping marketing and documentation open."
      >
        <SpecTable
          caption="Application routes and authentication gates"
          headers={["Surface", "Routes", "Auth Gate", "Chrome"]}
          rows={[
            [
              <strong key="pub">Public</strong>,
              <span key="pub-r" className="font-mono text-xs">
                /, /docs, /docs/*, /login, /organizations, /privacy, /terms, /cookies
              </span>,
              "None (always accessible)",
              "Floating SiteNav + SiteFooter",
            ],
            [
              <strong key="guest">Guest-capable tools</strong>,
              <span key="guest-r" className="font-mono text-xs">
                /quiz, /resume-builder
              </span>,
              "Guest try-out allowed; sign in for saved history & proctored modes",
              "App Sidebar",
            ],
            [
              <strong key="stu">Protected student</strong>,
              <span key="stu-r" className="font-mono text-xs">
                /dashboard, /scanner, /projects, /plan, /interview, /results, /settings
              </span>,
              <span key="stu-c" className="inline-flex items-center gap-1.5">
                <MethodBadge method="GET" />
                <code>ssn_session</code> cookie (redirects to <code>/login?next=…</code>)
              </span>,
              "App Sidebar + Status Bar",
            ],
            [
              <strong key="org">Organization Admin</strong>,
              <span key="org-r" className="font-mono text-xs">
                /org
              </span>,
              <span key="org-c">
                <code>ssn_org_session</code> cookie (redirects to <code>/login?tab=org&amp;next=/org</code>)
              </span>,
              "Org 4-tab Command Center",
            ],
            [
              <strong key="ops">Ops telemetry</strong>,
              <span key="ops-r" className="font-mono text-xs">
                /ops
              </span>,
              <span key="ops-c">
                <code>ssn_ops</code> cookie via <code>DEV_SECRET</code>
              </span>,
              "Standalone Ops Console",
            ],
          ]}
        />

        <Callout variant="tip" title="Offline & mock-friendly by design">
          <p>
            With <code>MOCK_MODE=true</code> and <code>LOCAL_MODE=auto</code>, the entire
            application—including resume scanning, study plans, quizzes, and mock interviews—runs
            locally with zero external API keys or email servers required.
          </p>
        </Callout>
      </DocSection>
    </>
  );
}
