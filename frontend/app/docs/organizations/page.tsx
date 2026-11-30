import type { Metadata } from "next";
import { Callout } from "@/components/docs/Callout";
import { CodeBlock } from "@/components/docs/CodeBlock";
import {
  DocHeader,
  DocSection,
  DocSubSection,
  SpecTable,
  StepList,
} from "@/components/docs/DocsPrimitives";

export const metadata: Metadata = {
  title: "Organizations Guide",
  description:
    "Production deployment, Org Admin registration and verification, bulk CSV cohort provisioning, Learner Momentum Radar, 360° student actions, and Placement Drive shortlists.",
};

export default function OrganizationsDocsPage() {
  return (
    <>
      <DocHeader
        eyebrow="Institutions & L&D"
        title="Organizations Guide"
        lead="Run Skill Scout Nexus for a university, autonomous institute, law/commerce college, or corporate L&D cohort from a single unified portal."
        badges={["/login?tab=org", "/org Admin Portal", "Bulk CSV (1,000 rows)", "Executive PDF"]}
      />

      <DocSection
        id="production-deployment"
        title="Production deployment & persistence"
        subtitle="Mount persistent storage at /data and enable strict production auth flags before onboarding students."
      >
        <p>
          In production, the unified Next.js application serves both student tools and the{" "}
          <code>/org</code> Admin Command Center while managing the internal Python FastAPI worker
          (or connecting to a remote worker via <code>EXTERNAL_API_ORIGIN</code>).
        </p>

        <SpecTable
          caption="Required production environment settings"
          headers={["Setting", "Production Value", "Why It Matters"]}
          rows={[
            [<code>LOCAL_MODE</code>, <code>false</code>, "Enforces multi-user accounts and 9-digit email verification instead of single-student laptop mode"],
            [<code>MOCK_MODE</code>, <code>false</code>, "Routes resume parsing, quizzes, and voice rubrics to live AI providers (requires provider keys + models)"],
            [<code>DB_PATH</code>, <code>/data/placementiq.db</code>, "Must sit on a persistent disk mount (/data) so accounts, sessions, and resumes survive restarts"],
            [<code>TELEMETRY_DB_PATH</code>, <code>/data/placement_nexus.db</code>, "Local SQLite cohort analytics database on persistent disk"],
            [<code>AUTH_PEPPER</code>, "32+ char random secret", "Server-side HMAC pepper mixed into PBKDF2-SHA256 hashes; keep constant across deployments"],
            [<code>COOKIE_SECURE</code>, <code>true</code>, "Ensures ssn_session and ssn_org_session cookies are transmitted strictly over HTTPS"],
            [<span key="smtp"><code>SMTP_EMAIL</code> / <code>SMTP_APP_PASSWORD</code></span>, "Configured SMTP", "Delivers 9-digit verification codes, welcome credentials, and Momentum Nudge emails"],
            [<span key="db"><code>DATABASE_URL</code> / <code>SUPABASE_DB_URL</code></span>, "Optional Postgres URL", "Async background write-through telemetry sync (e.g. Supabase pooler :6543); never stores credentials"],
          ]}
        />

        <CodeBlock
          language="dotenv"
          filename=".env.production (key names only)"
          code={`LOCAL_MODE=false
MOCK_MODE=false
DB_PATH=/data/placementiq.db
TELEMETRY_DB_PATH=/data/placement_nexus.db
AUTH_PEPPER=<your-random-secret>
COOKIE_SECURE=true
APP_URL=https://your-campus-domain.example
SMTP_EMAIL=<outbound-sender-address>
SMTP_APP_PASSWORD=<smtp-app-password>
# Optional async telemetry sync:
DATABASE_URL=<postgres-pooler-connection-string>`}
        />

        <Callout variant="warn" title="Persistent disk requirement">
          <p>
            Ephemeral container filesystems wipe SQLite files on redeploy. Always mount a persistent
            volume at <code>/data</code> when hosting on PaaS/container platforms. Even when{" "}
            <code>DATABASE_URL</code> is set, PostgreSQL receives telemetry syncs only—credentials,
            resumes, and admin sessions remain in <code>DB_PATH</code>.
          </p>
        </Callout>
      </DocSection>

      <DocSection
        id="org-registration"
        title="Org Admin registration & verification"
        subtitle="Create an organization account at /login?tab=org, verify ownership with a 9-digit code, and unlock /org."
      >
        <p>
          Navigate to <code>/login?tab=org</code> to sign in or register a new organization. New
          registrations are validated against <code>OrganizationForm</code> rules before an admin
          session (<code>ssn_org_session</code>) is granted:
        </p>

        <SpecTable
          caption="Organization registration field validation"
          headers={["Field", "Validation Rule", "Example"]}
          rows={[
            [<code>org_code</code>, "3–30 chars ^[A-Z0-9][A-Z0-9-]{2,29}$ (auto-uppercased, immutable)", <code>ACME-BLR-2027</code>],
            [<code>name</code>, "Required organization display name (max 200 chars)", "Acme Institute of Technology"],
            [<code>org_type</code>, "One of University, Autonomous Institute, Law/Commerce College, Corporate L&D", "University"],
            [<code>official_domain</code>, "Optional bare domain without protocol or path", <code>dbit.co.in</code>],
            [<code>academic_batch</code>, "Matches ^\\d{4}(-\\d{4})?$", <code>2026-2027</code>],
            [<code>contact_phone</code>, "Optional ^\\+?\\d[\\d ()-]{6,18}$", "+91 80 1234 5678"],
            [<span key="adm"><code>admin_name</code> &amp; <code>admin_email</code></span>, "Unique admin email (max 254 chars, immutable)", "placement@acme.edu"],
            [<code>password</code>, "8–128 chars, letters + digits, excludes email local-part", "—"],
          ]}
        />

        <StepList
          steps={[
            {
              title: "Submit organization registration",
              body: "Creating the organization sets admin_verified = 0 and sends a 9-digit verification code (10-minute TTL) to the admin email (or logs it to data/.mail_outbox.log when SMTP is unconfigured).",
            },
            {
              title: "Complete 9-digit verification",
              body: "Enter the XXX-XXX-XXX code. Organizations do not sync to cloud telemetry until admin_verified = 1.",
            },
            {
              title: "Lockout & password recovery",
              body: "Five consecutive incorrect passwords or verification codes lock the admin account for 15 minutes. Forgot-password recovery uses the same 9-digit email verification flow.",
            },
          ]}
        />
      </DocSection>

      <DocSection
        id="bulk-provisioning"
        title="Bulk CSV provisioning & Quick-Add"
        subtitle="Enroll up to 1,000 students in a single atomic transaction with formula-injection protection and one-time credentials."
      >
        <p>
          Inside the <code>/org</code> portal, open the provisioning tab to upload a CSV roster or
          add individual students with Quick-Add.
        </p>

        <DocSubSection title="CSV limits, columns & accepted aliases">
          <ul>
            <li>
              <strong>File limits:</strong> Maximum <strong>1 MB</strong> (<code>1,000,000</code>{" "}
              bytes) and <strong>1,000 rows</strong>. Supported encodings: <code>utf-8-sig</code>,{" "}
              <code>cp1252</code>, <code>latin-1</code>; delimiters: <code>,</code>, <code>;</code>,
              or tab.
            </li>
            <li>
              <strong>Security sanitization:</strong> Strips control characters and leading{" "}
              <code>=</code>, <code>+</code>, <code>-</code>, <code>@</code>, <code>\t</code>, and{" "}
              <code>\r</code> characters to prevent spreadsheet formula injection.
            </li>
          </ul>

          <SpecTable
            caption="Bulk student CSV schema"
            headers={["Column", "Requirement", "Accepted Header Aliases & Behavior"]}
            rows={[
              [<code>name</code>, "Required", "full_name, fullname, student_name, student"],
              [<code>email</code>, "Required", "student_email, email_address, email_id, e_mail, mail"],
              [<code>main_domain</code>, "Required", "maindomain, domain, stream, faculty, school (e.g. cs, ece, commerce, law)"],
              [<code>subdomain</code>, "Required", "sub_domain, department, branch, specialization, specialisation, discipline"],
              [<code>target_role</code>, "Optional", "role, job_role, career_role, target — blank auto-maps to best catalog role for the subdomain"],
              [<code>batch_year</code>, "Optional", "batch, year, graduation_year, passing_year"],
              [<code>phone</code>, "Ignored", "Accepted in legacy CSVs for compatibility, never stored (data minimization)"],
            ]}
          />
        </DocSubSection>

        <CodeBlock
          language="csv"
          filename="org_students_template.csv"
          code={`name,email,main_domain,subdomain,target_role,batch_year
Aarav Sharma,aarav.sharma@college.edu,cs,Computer Science & Engineering,Backend Engineer,2027
Diya Nair,diya.nair@college.edu,commerce,B.Com Finance,,2027`}
        />

        <DocSubSection title="Preview statuses, atomic creation & one-time credentials">
          <p>
            Before committing, every row is validated and tagged as <code>Ready</code>,{" "}
            <code>Duplicate</code> (within the CSV or existing DB), <code>Invalid Email</code>,{" "}
            <code>Missing Field</code>, <code>Unknown Domain</code>, or <code>Unknown Role</code>.
            Confirming provisions all <code>Ready</code> rows atomically:
          </p>
          <ul>
            <li>
              Generates unique lowercase usernames (3–20 chars), readable 12-character temporary
              passwords (no <code>0/O/1/l/I</code> look-alikes), and 9-digit welcome codes (
              <strong>7-day TTL</strong>).
            </li>
            <li>
              Hashes passwords in parallel (PBKDF2 600k rounds), initializes starting benchmark
              profiles, queues welcome emails, and presents a <strong>one-time UTF-8 BOM CSV</strong>{" "}
              (<code>Name, Login email, Username, Temporary password, 9-digit code, Main domain, Subdomain, Target role</code>)
              for immediate download.
            </li>
            <li>
              <strong>Quick-Add:</strong> Enrolls a single student with identical validation,{" "}
              <code>Auto (best fit)</code> role mapping, and the same one-time credential banner.
            </li>
          </ul>
        </DocSubSection>
      </DocSection>

      <DocSection
        id="cohort-overview"
        title="Cohort Overview & Momentum Radar"
        subtitle="Track placement readiness across streams, spot stalled learners early, and diagnose cohort skill gaps."
      >
        <p>
          The Overview tab aggregates live metrics from <code>TELEMETRY_DB_PATH</code> (excluding
          suspended accounts from readiness tiers):
        </p>
        <ul>
          <li>
            <strong>Six Cohort KPIs:</strong> Enrolled students, Active learners (quiz or voice
            session within the last 14 days), Avg resume match %, Avg quiz score %, Avg voice score
            (<code>/15</code>), and Placement-ready count (clearing both quiz and voice cutoffs).
          </li>
          <li>
            <strong>Strict 5-Stage Readiness Funnel:</strong> <code>Enrolled</code> →{" "}
            <code>Resume scanned</code> → <code>Plan active</code> (&ge; 1 task completed) →{" "}
            <code>Quiz passed</code> (avg &ge; <code>quiz_cutoff_pct</code>) →{" "}
            <code>Voice cleared</code> (avg &ge; <code>voice_cutoff_score</code>). Each stage
            requires clearing all prior stages.
          </li>
          <li>
            <strong>Three Readiness Tiers:</strong> <code>Ready</code> (both pass marks met),{" "}
            <code>At Risk</code> (unassessed or readiness &lt; 50), and <code>In Progress</code>{" "}
            (all other active/invited students).
          </li>
        </ul>

        <SpecTable
          caption="Learner Momentum Radar stages"
          headers={["Stage", "Criteria"]}
          rows={[
            [<strong>Placement Ready</strong>, "Resume scanned, >70% study plan done, and both quiz and voice cutoffs cleared"],
            [<strong>On Track</strong>, "Active within last 3 days (< 5 days inactive), >=30% study plan done, quiz cutoff cleared or progressing"],
            [<strong>Falling Behind</strong>, "Active (< 5 days inactive), but <30% study plan done or below quiz cutoff"],
            [<strong>Stalled</strong>, "Provisioned with 0 activity ever, or >= 5 days since last activity"],
          ]}
        />

        <p>
          Overview also surfaces readiness by <code>Main domain</code> / <code>Subdomain</code>, a{" "}
          <strong>Skill-gap heatmap</strong> (top 10 missing skills), Quiz &amp; Voice score
          histograms, a Weekly quiz trend (once quizzes span &ge; 2 weeks), a Voice rubric
          criterion breakdown (<code>/5</code> each), <strong>Top performers</strong> (top 5), and{" "}
          <strong>Needs attention</strong> (up to 5 lowest-readiness non-ready learners).
        </p>
      </DocSection>

      <DocSection
        id="student-directory"
        title="360° Student Directory & actions"
        subtitle="Filter cohorts, inspect per-student telemetry across four sub-tabs, and perform administrative interventions."
      >
        <p>
          Filter the Student Directory by free-text search (name, username, email, role, subdomain),
          multi-select <code>Main domain</code> and cascading <code>Subdomain</code>, account
          status (<code>active</code>, <code>invited</code>, <code>suspended</code>), and readiness
          tier. Export filtered or full cohorts as <code>progress-report-YYYY-MM-DD.csv</code> (19
          columns, UTF-8 BOM, formula-safe).
        </p>
        <p>
          Selecting any student opens their <strong>360° Profile</strong> (readiness ring, quiz and
          voice pass-mark deltas, study plan %, and 4-step journey progress) with four tabs:
        </p>
        <ul>
          <li>
            <strong>Skills &amp; Plan:</strong> Resume match %, matched vs. missing skill chips, and
            per-week study plan completion bars.
          </li>
          <li>
            <strong>Quizzes:</strong> Score trend chart, weakest-first topic breakdown, and
            attempt history table.
          </li>
          <li>
            <strong>Voice Sessions:</strong> Per-session <code>/15</code> score, Content/Clarity/Confidence{" "}
            <code>/5</code> scores, proctor flags, feedback, and full transcripts.
          </li>
          <li>
            <strong>Admin Actions:</strong>
            <ul>
              <li>
                <em>Reset credentials:</em> Issues a new 12-char temp password + 9-digit welcome
                code, revokes all active sessions, emails the student, and displays a one-time
                download banner (blocked for suspended accounts).
              </li>
              <li>
                <em>Suspend / Reactivate:</em> Immediately signs the student out everywhere and
                blocks login; reactivation restores <code>invited</code> (if password change is
                pending) or <code>active</code>.
              </li>
              <li>
                <em>Learner Momentum Nudge:</em> Available for <code>Falling Behind</code> or{" "}
                <code>Stalled</code> students; emails a personalized reminder with pending tasks.
              </li>
              <li>
                <em>Reassign Domain / Subdomain / Role:</em> Updates career track; if no resume has
                been scanned yet, resets baseline profile to the new role&apos;s benchmark skills.
              </li>
              <li>
                <em>Individual PDF Report:</em> Downloads <code>progress-&lt;username&gt;.pdf</code>.
              </li>
            </ul>
          </li>
        </ul>
      </DocSection>

      <DocSection
        id="settings-shortlist"
        title="Settings & Placement Shortlist"
        subtitle="Configure pass marks, filter recruiter shortlists, and export top-25 executive PDFs."
      >
        <p>
          In Settings, admins can update <code>Organization name</code>, <code>Location</code>,{" "}
          <code>Academic batch</code>, <code>Quiz pass mark (%)</code> (0–100, default{" "}
          <strong>70</strong>), and <code>Voice pass mark (/15)</code> (0–15, default{" "}
          <strong>10</strong>). Both <code>org_code</code> and <code>admin_email</code> remain
          immutable. A Service Health panel displays active AI providers, voice tier, and telemetry
          sync status.
        </p>

        <DocSubSection title="Placement Drive Shortlist Builder & Exports">
          <p>
            Filter eligible candidates by <code>Main domain</code>, <code>Subdomain</code>, minimum
            quiz average (%), and minimum voice average (<code>/15</code>). Suspended students are
            always excluded, and results sort by readiness descending.
          </p>
          <ul>
            <li>
              <strong><code>placement-shortlist-YYYY-MM-DD.csv</code> (12 columns):</strong>{" "}
              <code>Name, Email, Main domain, Subdomain, Target role, Readiness (/100), Resume match (%), Quiz average (%), Voice average (/15), Voice best (/15), Proctor flags, Proctor breach</code>{" "}
              (<code>BREACH</code> / <code>CLEARED</code>).
            </li>
            <li>
              <strong><code>executive-summary-YYYY-MM-DD.pdf</code>:</strong> Recruiter-ready PDF
              containing organization metadata, pass-mark cutoffs, cohort KPIs, readiness funnel,
              domain breakdown, drive filter criteria, and the <strong>top 25 shortlisted
              candidates</strong>.
            </li>
          </ul>
        </DocSubSection>
      </DocSection>
    </>
  );
}
