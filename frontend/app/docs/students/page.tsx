import type { Metadata } from "next";
import { Callout } from "@/components/docs/Callout";
import {
  DocHeader,
  DocSection,
  DocSubSection,
  SpecTable,
  StepList,
} from "@/components/docs/DocsPrimitives";

export const metadata: Metadata = {
  title: "Individual Students Guide",
  description:
    "Step-by-step student tutorials covering onboarding, 9-digit verification, Resume Scanner, Dashboard, ATS Resume Hub, Project Space, Study Plan, Proctored Quiz, Voice Interview, ProctorGuard, Results, and Settings.",
};

export default function StudentsDocsPage() {
  return (
    <>
      <DocHeader
        eyebrow="Learner Walkthroughs"
        title="Individual Students Guide"
        lead="Step-by-step tutorials for every student tool—from onboarding and resume scanning to proctored quizzes, hands-free voice interviews, and weekly roadmaps."
        badges={["12 Career Domains", "ATS + GitHub Import", "Proctored Quiz & Voice", "Exportable Reports"]}
      />

      <DocSection
        id="getting-started"
        title="Getting started & verification"
        subtitle="Self-registration, organization-invited welcome login, 9-digit codes, and how career domain locking works."
      >
        <StepList
          steps={[
            {
              title: "Self-signup or Organization Welcome sign-in (/login)",
              body: (
                <>
                  <strong>Individual learners:</strong> Enter your name, lowercase username (3–20
                  chars using letters, digits, <code>.</code>, <code>-</code>, <code>_</code>),
                  email, target job role, password (8–128 chars with both letters and digits), and
                  tick the consent checkbox.
                  <br />
                  <strong>Organization students:</strong> Sign in with the login email, 12-character
                  temporary password, and 9-digit welcome code (7-day TTL) provided by your
                  institution. A reminder banner will prompt you to set a personal password.
                </>
              ),
            },
            {
              title: "Verify your 9-digit code (or use LOCAL_MODE offline)",
              body: (
                <>
                  In online deployments, enter the <code>XXX-XXX-XXX</code> verification code sent
                  to your email (10-minute TTL, up to 5 tries, 30s resend cooldown). When running
                  locally with <code>LOCAL_MODE=auto</code> (no SMTP/cloud DB configured), sign-in
                  completes immediately without email codes.
                </>
              ),
            },
            {
              title: "Understand Domain Lock vs. Target Role flexibility",
              body: (
                <>
                  Creating an account, saving your first resume, or joining an organization locks
                  your primary <strong>Career Domain</strong> across 12 supported fields (CS, ECE,
                  Mech, Civil, EEE, Biotech, Healthcare, Commerce, Law, Corporate/Management,
                  Central Govt, State Govt). You can still switch your{" "}
                  <strong>Target Job Role</strong> within that domain anytime in{" "}
                  <code>/settings</code>.
                </>
              ),
            },
          ]}
        />
      </DocSection>

      <DocSection
        id="scanner"
        title="Resume Scanner (/scanner)"
        subtitle="Benchmark your current resume against target role requirements and compute your starting readiness score."
      >
        <ul>
          <li>
            <strong>Upload or test samples:</strong> Upload a <code>.pdf</code>, <code>.docx</code>,
            or <code>.txt</code> resume (up to <strong>5 MB</strong>, max 30 PDF pages, max 200,000
            extracted characters) with the consent checkbox ticked, or pick one of the{" "}
            <strong>6 built-in sample resumes</strong> without uploading personal data.
          </li>
          <li>
            <strong>Skill &amp; qualification extraction:</strong> Matches required skills and known
            aliases against your target role, detects your degree/stream, and highlights both{" "}
            <strong>Matched Skills</strong> and <strong>Missing Skill Gaps</strong>.
          </li>
          <li>
            <strong>Readiness formula:</strong> Your overall readiness combines{" "}
            <code>0.3 × Resume Match + 0.4 × Quiz Average + 0.3 × Voice Average</code>.
          </li>
          <li>
            <strong>Next step:</strong> Click <em>Build a 7-day roadmap for these gaps</em> to
            jump straight into <code>/plan</code>. If background preloading is enabled in Settings,
            the server begins preparing your roadmap, initial critic quiz, and voice prompts
            automatically.
          </li>
        </ul>
      </DocSection>

      <DocSection
        id="dashboard"
        title="Student Dashboard (/dashboard)"
        subtitle="Monitor your readiness score, study streak, topic weaknesses, and cohort percentile at a glance."
      >
        <p>
          Your dashboard acts as the command center after sign-in:
        </p>
        <ul>
          <li>
            <strong>Next Best Action &amp; Readiness Ring:</strong> Shows your <code>/100</code>{" "}
            score alongside Quizzes Taken, Answer Accuracy %, Study Streak (current and longest),
            and Mock Interview count.
          </li>
          <li>
            <strong>Charts &amp; Heatmaps:</strong> Readiness trend line, Topic Weakness bar chart,
            12-week activity heatmap, accuracy grid, syllabus focus chips, and Topics &amp; Trend
            status badges (<code>improving</code>, <code>steady</code>, <code>slipping</code>,{" "}
            <code>new</code>).
          </li>
          <li>
            <strong>Calendar &amp; Org Progress:</strong> Quick <code>.ics</code> / Google Calendar
            shortcuts, recent interview summaries, AI Agent/Critic telemetry, and—for org-enrolled
            learners—an <strong>Organization Progress Card</strong> with stage checklist and
            anonymized batch percentile (shown once cohort size &ge; 5).
          </li>
        </ul>
      </DocSection>

      <DocSection
        id="resume-builder"
        title="ATS Resume Hub (/resume-builder)"
        subtitle="Draft, audit, version, and export single-column ATS-ready PDFs alongside verified certificates."
      >
        <DocSubSection title="Tab 1: ATS Resume Builder">
          <ul>
            <li>
              <strong>Degree Role Finder:</strong> Filter eligible roles (<code>Now</code> vs{" "}
              <code>On completion</code>) by your degree, specialization, and status via{" "}
              <code>/api/roles-for-degree</code>.
            </li>
            <li>
              <strong>Import from GitHub URL:</strong> Paste a public repository URL to parse its{" "}
              <code>README.md</code> into a pitch, tech stack, up to 3 STAR bullets, and 2 viva
              questions (automatically synced to Project Space and Voice Interviews).
            </li>
            <li>
              <strong>What to Add Next:</strong> Signed-in nudges flag resumes older than 14 days
              and recommend adding skills mastered at &ge; 70% quiz average or completed projects.
            </li>
            <li>
              <strong>Live Debounced ATS Audit &amp; XYZ Bullet Polisher:</strong> Scores your draft
              0–100 (<code>&ge;80 Strong</code>, <code>&ge;60 Fair</code>, <code>&lt;60 Weak</code>
              ) across degree fit, action verbs, metrics, and role keywords. Signed-in users can
              rewrite bullets (up to 400 chars) into{" "}
              <em>&ldquo;Accomplished X, measured by Y, by doing Z&rdquo;</em> format without
              inventing numbers.
            </li>
            <li>
              <strong>Versions, Diff &amp; PDF Export:</strong> Export a clean single-column PDF,
              save numbered versions, inspect your ATS score trend chart, diff any two versions, or
              download historical PDFs.
            </li>
          </ul>
        </DocSubSection>

        <DocSubSection title="Tab 2 (Resume Scan) & Tab 3 (Certificates)">
          <p>
            Run an inline skill-gap scan in Tab 2, or upload Course &amp; Hackathon certificates
            (PDF, PNG, JPG, DOCX, TXT) in Tab 3 to extract skills automatically, toggle{" "}
            <code>On resume</code> inclusion, download, or delete records.
          </p>
        </DocSubSection>
      </DocSection>

      <DocSection
        id="projects"
        title="Project Space (/projects)"
        subtitle="Document computing repositories, log build progress, and prepare for project viva questions."
      >
        <p>
          Unlocked for computing domains (<code>code_space: true</code>), Project Space tracks your
          technical portfolio:
        </p>
        <ul>
          <li>
            <strong>Create or Import from GitHub:</strong> Store project name, repo URL, tech stack,
            status (<code>Idea</code>, <code>In progress</code>, <code>Done</code>), highlights
            (line 1 pitch + resume bullets), README notes, and an <code>On resume</code> sync
            toggle.
          </li>
          <li>
            <strong>Viva Prep &amp; Work Logs:</strong> Imported repos store generated viva
            questions for Voice Interviews, while posting updates via <em>Log update</em> populates
            your 12-week SVG contribution heatmap and Latest Activity feed.
          </li>
        </ul>
      </DocSection>

      <DocSection
        id="study-plan"
        title="Study Plan & Roadmap (/plan)"
        subtitle="Turn weak topics into adaptive weekly schedules, 7-day skill-gap sprints, and calendar reminders."
      >
        <ul>
          <li>
            <strong>Adaptive Weekly Plan:</strong> Generated by the Planner + Critic graph, weak
            topics (&lt; 50% accuracy) are guaranteed at least <strong>50% of weekly study
            minutes</strong>. Review day cards (30–240 min), subtopics, practice goals, deep-reading
            picks, day completion checkboxes, and the Minutes Shift comparison chart.
          </li>
          <li>
            <strong>Calendar &amp; Checklist Exports:</strong> Download a standard <code>.ics</code>{" "}
            file, email the plan + <code>.ics</code> to yourself, open per-day{" "}
            <em>Add to GCal</em> deep links, or copy a Google Keep / Tasks <code>[ ]</code>{" "}
            Markdown checklist.
          </li>
          <li>
            <strong>7-Day Skill-Gap Roadmap:</strong> Select up to 7 missing skills to build a
            focused 7-day objective list with curated free official resources and micro-task
            checkboxes synced to your weekly plan.
          </li>
          <li>
            <strong>Books &amp; Field Guides:</strong> Filter curated textbooks and GitHub
            learning repositories by <code>Beginner</code>, <code>Intermediate</code>, or{" "}
            <code>Advanced</code>.
          </li>
        </ul>
      </DocSection>

      <DocSection
        id="quiz-arena"
        title="Proctored Quiz Arena (/quiz)"
        subtitle="Practice with instant bank drills or launch critic-verified, proctored assessments."
      >
        <SpecTable
          caption="Quiz modes available in /quiz"
          headers={["Mode", "Availability", "Key Capabilities"]}
          rows={[
            [
              <strong>Instant Question-Bank Mode</strong>,
              "Guest or signed-in",
              "Pick domain, topic, difficulty (easy/medium/hard), and count (5–20); keyboard shortcuts (1–9 / A–F, Enter); >=80% steps difficulty up, <50% steps down.",
            ],
            [
              <strong>Multi-Topic Adaptive Quiz</strong>,
              "Signed-in + ProctorGuard",
              "Select multiple topic pills (ordered weakest-first), set 1–50 per topic (max 100), tune the Easy/Medium/Hard mix slider (100% total), review Bloom's/difficulty/topic grids, and export .md.",
            ],
            [
              <strong>Quick Skill Critic Quiz</strong>,
              "Signed-in + ProctorGuard",
              "Target 1 gap skill (3, 5, or 10 questions). Critic agent checks factual accuracy, unambiguous single answers, and option-length balance before serving.",
            ],
          ]}
        />
      </DocSection>

      <DocSection
        id="mock-interview"
        title="Written & Voice Interviews (/interview)"
        subtitle="Rehearse domain, behavioural, or GitHub project viva interviews under realistic proctored conditions."
      >
        <ul>
          <li>
            <strong>Written Mock Interview:</strong> Choose a domain track or HR / Technical /
            Project track (5 turns). Questions stream via SSE (<code>step</code> →{" "}
            <code>result</code>) after critic verification. Submit answers (or use{" "}
            <em>Next question</em> to skip) for 0–5 scores across <code>relevance</code>,{" "}
            <code>depth</code>, <code>structure</code>, and <code>clarity</code>, model answers,
            and <code>.md</code> feedback export.
          </li>
          <li>
            <strong>Hands-Free Voice Interview:</strong> Select <code>Technical</code>,{" "}
            <code>Situational</code>, or <code>Behavioural</code> style plus the optional{" "}
            <strong>GitHub Project Viva questions</strong> toggle. Questions play via the 4-tier TTS
            cascade; continuous <code>SpeechRecognition</code> (<code>en-IN</code>) captures your
            answer and triggers a <strong>5-second silence auto-send countdown</strong> (with{" "}
            <em>Continue Speaking</em>, <em>Hold Auto-Send</em>, <em>Clear</em>, and manual
            textarea fallback).
          </li>
          <li>
            <strong>0–15 Voice Rubric:</strong> Graded across <strong>Content Knowledge</strong>{" "}
            (0–5), <strong>Verbal Clarity / STAR</strong> (0–5), and{" "}
            <strong>Confidence &amp; Demeanor</strong> (0–5), yielding a tier (
            <code>Excellent</code> &ge; 13, <code>Proficient</code> &ge; 10,{" "}
            <code>Needs Improvement</code> &ge; 7, <code>Unsatisfactory</code> &lt; 7) and
            suspicious-gap flags (terse &lt; 22 words, off-topic, or keyword stuffing).
          </li>
        </ul>
      </DocSection>

      <DocSection
        id="proctor-guard"
        title="Browser Proctoring (<ProctorGuard>)"
        subtitle="Live camera, microphone, fullscreen, and AI vision monitoring with a strict 3-strike policy."
      >
        <p>
          Proctored quizzes and mock interviews require passing the blocking setup modal—granting
          live <strong>Camera</strong>, <strong>Microphone</strong>, and{" "}
          <strong>Fullscreen</strong> (plus Keyboard Lock on <code>Escape</code> where supported)—before
          questions unlock. A floating PiP monitor displays your preview, sensor status, and{" "}
          <code>Flags: X/3</code>.
        </p>
        <ul>
          <li>
            <strong>Browser &amp; Focus Signals:</strong> <code>TAB_SWITCH</code>,{" "}
            <code>WINDOW_BLUR</code>, <code>APP_SWITCH</code> (Alt+Tab / Cmd+Tab / Ctrl+Tab),{" "}
            <code>FULLSCREEN_EXIT</code>, <code>CAMERA_ABSENT</code>, and <code>MIC_ABSENT</code>.
          </li>
          <li>
            <strong>AI Vision &amp; Audio Signals:</strong> <code>@mediapipe/tasks-vision</code>{" "}
            BlazeFace (with Canvas CV fallback) detects <code>MULTIPLE_PERSONS</code>,{" "}
            <code>NO_FACE</code>, <code>LOOKING_AWAY</code>, and <code>SUSPICIOUS_MOVEMENT</code>;
            Web Audio RMS detects <code>LOUD_NOISE</code> (automatically paused while the AI
            interviewer is speaking in Voice mode).
          </li>
          <li>
            <strong>3-Strike Auto-Submit:</strong> Advancing from <code>clean → warned → breached</code>{" "}
            on strike 3 immediately force-submits the assessment and logs{" "}
            <code>PROCTOR_BREACH</code>.
          </li>
        </ul>

        <Callout variant="info" title="Privacy of proctoring signals">
          <p>
            Webcam frames and microphone RMS levels are analyzed locally in your browser. Only
            compact flag labels and timestamps are logged to the integrity record—raw video and
            audio streams are never uploaded or stored for proctoring.
          </p>
        </Callout>
      </DocSection>

      <DocSection
        id="results-scorecard"
        title="Results Scorecard (/results)"
        subtitle="Inspect full performance history across five tabs and export a comprehensive Markdown report."
      >
        <p>
          The top summary displays 5 KPIs (Quizzes completed, Overall accuracy, Mock interviews
          count, Avg interview score <code>/5</code> &amp; <code>/15</code>, and Study streak) plus
          a one-click <code>skill-scout-results-YYYYMMDD.md</code> download across five tabs:
        </p>
        <ol className="space-y-1.5 pl-5 [&_li]:list-decimal">
          <li>
            <strong>Overview &amp; Topic Mastery:</strong> Role coverage, plan progress, topic
            mastery with next recommended difficulty, and accuracy by difficulty.
          </li>
          <li>
            <strong>Quiz Results:</strong> Filter by topic and mode with expandable question-by-question
            review tables.
          </li>
          <li>
            <strong>Mock Interview Results:</strong> Filter All / Voice / Written, view criterion
            averages, targeted tips, full turn transcripts, and voice proctor records.
          </li>
          <li>
            <strong>Proctoring &amp; Critic Log:</strong> Complete integrity audit trail, AI Agent
            &amp; Critic telemetry, and recent critic rejections.
          </li>
          <li>
            <strong>System Benchmark:</strong> Displays model benchmark summaries when{" "}
            <code>evaluation/results/summary.json</code> is present.
          </li>
        </ol>
      </DocSection>

      <DocSection
        id="account-settings"
        title="Account Settings (/settings)"
        subtitle="Manage background preloading, device sessions, target role switches, and permanent account deletion."
      >
        <ul>
          <li>
            <strong>Preferences:</strong> Toggle speculative background preloading (
            <code>preload</code>, off by default per student) and new-device sign-in email alerts (
            <code>login_alerts</code>).
          </li>
          <li>
            <strong>Signed-in Devices:</strong> Inspect browser, OS, IP, approximate location, and
            timestamps for active sessions, with individual <em>Sign out</em> and{" "}
            <em>Sign out all other devices</em> controls.
          </li>
          <li>
            <strong>Password &amp; Target Role:</strong> Change your password (8–128 chars, letters +
            digits) or switch your Target Job Role within your locked Career Domain.
          </li>
          <li>
            <strong>Delete My Account:</strong> Permanently removes your account, sessions, resume
            versions, quizzes, interviews, and study plans after typing your username to confirm.
          </li>
        </ul>
      </DocSection>
    </>
  );
}
