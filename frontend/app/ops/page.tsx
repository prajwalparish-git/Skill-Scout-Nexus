"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Award,
  BookOpen,
  Briefcase,
  Check,
  CheckCircle2,
  Cpu,
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  FileUp,
  FolderGit2,
  Globe,
  HelpCircle,
  Laptop,
  ListChecks,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Search,
  Server,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Terminal,
  Trash2,
  Users,
  Wrench,
} from "lucide-react";
import { ApiError, get, post } from "@/lib/api";
import { useCandidate } from "@/lib/candidate";
import { Badge, ErrorNote, Loading, PageHeader } from "@/components/ui";

type Row = Record<string, string | number | boolean | null>;
type Overview = {
  generated_at: number;
  totals: {
    students: number;
    verified: number;
    live_sessions: number;
    quiz_attempts: number;
    events_24h: Record<string, number>;
    bank_questions: number;
    db_size_mb: number;
  };
  students: Row[];
  events: Row[];
  sessions: Row[];
  ai_usage: Row[];
  providers: Row[];
  db_stats: {
    file_size_mb: number;
    path: string;
    tables: Record<string, number>;
  };
  system: Record<string, unknown> & { sync: Record<string, unknown> };
};

type UserDetails = {
  student: Row;
  sessions: Row[];
  events: Row[];
  quizzes: Row[];
  certificates: Row[];
  resumes: Row[];
};

const time = (v: unknown) => {
  if (v === null || v === undefined || v === "") return "—";
  const d = typeof v === "number" ? new Date(v * 1000) : new Date(String(v).replace(" ", "T") + (String(v).endsWith("Z") ? "" : "Z"));
  return isNaN(d.getTime()) ? String(v) : d.toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
};
const show = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : typeof v === "boolean" ? (v ? "yes" : "no") : String(v));

export default function OpsControlCenterPage() {
  const { ops, loading: candidateLoading } = useCandidate();
  const [activeTab, setActiveTab] = useState<"overview" | "user" | "questions" | "catalog" | "repos" | "playground">("overview");
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [denied, setDenied] = useState(false);
  const [busy, setBusy] = useState(false);

  // User Inspector State
  const [selectedUser, setSelectedUser] = useState("");
  const [userDetails, setUserDetails] = useState<UserDetails | null>(null);
  const [userLoading, setUserLoading] = useState(false);
  const [userSearchTerm, setUserSearchTerm] = useState("");

  // Question Add State
  const [qForm, setQForm] = useState({
    stream: "Engineering",
    domain: "Computer Science & IT",
    role: "Backend Developer",
    topic: "Python",
    difficulty: "medium",
    question: "",
    option_a: "",
    option_b: "",
    option_c: "",
    option_d: "",
    correct_option: "A",
    explanation: "",
    bloom_level: "understand",
  });
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [qStatus, setQStatus] = useState<string | null>(null);

  // Repo Add State
  const [repoForm, setRepoForm] = useState({
    repo: "",
    url: "",
    category: "system-design",
    level: "Intermediate",
    hours: 20,
    why: "",
    domains: "cs",
    topics: "System Design",
    skills: "App Architecture",
  });
  const [repoStatus, setRepoStatus] = useState<string | null>(null);

  // Catalog Add State
  const [domainForm, setDomainForm] = useState({
    id: "",
    name: "",
    stream: "Engineering",
    icon: "work",
    description: "",
    topics: "Core Concepts, Aptitude",
  });
  const [roleForm, setRoleForm] = useState({
    domain_id: "cs",
    name: "",
    description: "",
    recommended_degree: "Bachelor's Degree",
    ats_keywords: "Python, SQL, System Design",
  });
  const [catalogStatus, setCatalogStatus] = useState<string | null>(null);

  // Playground Test State
  const [testTopic, setTestTopic] = useState("Aptitude");
  const [testDiff, setTestDiff] = useState("medium");
  const [testQuizResult, setTestQuizResult] = useState<any>(null);
  const [testProctorResult, setTestProctorResult] = useState<any>(null);
  const [testAiResult, setTestAiResult] = useState<any>(null);
  const [testLoading, setTestLoading] = useState(false);

  const loadOverview = useCallback(() => {
    get<Overview>("/api/ops/overview").then(
      (d) => {
        setData(d);
        setError(null);
      },
      (e: Error) => (e instanceof ApiError && e.status === 401 ? setDenied(true) : setError(e.message))
    );
  }, []);

  useEffect(() => {
    if (candidateLoading) return;
    if (!ops) {
      setDenied(true);
      return;
    }
    loadOverview();
    const t = setInterval(loadOverview, 20000);
    return () => clearInterval(t);
  }, [candidateLoading, ops, loadOverview]);

  const loadUserDetails = async (identifier: string) => {
    if (!identifier) return;
    setUserLoading(true);
    setUserDetails(null);
    try {
      const res = await get<UserDetails>(`/api/ops/user/${encodeURIComponent(identifier)}/details`);
      setUserDetails(res);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setUserLoading(false);
    }
  };

  const handleVacuumDb = async () => {
    setBusy(true);
    try {
      await post("/api/ops/db/vacuum", {});
      loadOverview();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleAddQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    setQStatus(null);
    try {
      const res = await post<any>("/api/ops/questions/add", qForm);
      setQStatus(`Success: Question added! Bank size: ${res.new_total}`);
      setQForm((prev) => ({ ...prev, question: "", option_a: "", option_b: "", option_c: "", option_d: "", explanation: "" }));
      loadOverview();
    } catch (err) {
      setQStatus(`Error: ${(err as Error).message}`);
    }
  };

  const handleUploadCsv = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!csvFile) return;
    setQStatus(null);
    try {
      const formData = new FormData();
      formData.append("file", csvFile);
      const res = await fetch("/api/ops/questions/upload-csv", { method: "POST", body: formData });
      if (!res.ok) throw new Error(await res.text());
      const json = await res.json();
      setQStatus(`Success: Added ${json.added_count} questions (${json.skipped_count} skipped). Bank size: ${json.new_bank_size}`);
      setCsvFile(null);
      loadOverview();
    } catch (err) {
      setQStatus(`Error: ${(err as Error).message}`);
    }
  };

  const handleAddRepo = async (e: React.FormEvent) => {
    e.preventDefault();
    setRepoStatus(null);
    try {
      const payload = {
        ...repoForm,
        domains: repoForm.domains.split(",").map((s) => s.trim()).filter(Boolean),
        topics: repoForm.topics.split(",").map((s) => s.trim()).filter(Boolean),
        skills: repoForm.skills.split(",").map((s) => s.trim()).filter(Boolean),
      };
      const res = await post<any>("/api/ops/repos", payload);
      setRepoStatus(`Success: Repository ${res.repo} added to curated study library (total: ${res.total_repos})`);
      setRepoForm((prev) => ({ ...prev, repo: "", url: "", why: "" }));
    } catch (err) {
      setRepoStatus(`Error: ${(err as Error).message}`);
    }
  };

  const handleAddDomain = async (e: React.FormEvent) => {
    e.preventDefault();
    setCatalogStatus(null);
    try {
      const payload = {
        ...domainForm,
        topics: domainForm.topics.split(",").map((s) => s.trim()).filter(Boolean),
      };
      const res = await post<any>("/api/ops/catalog/domain", payload);
      setCatalogStatus(`Success: Domain ${res.domain} registered! Total domains: ${res.total_domains}`);
      setDomainForm({ id: "", name: "", stream: "Engineering", icon: "work", description: "", topics: "Core Concepts, Aptitude" });
    } catch (err) {
      setCatalogStatus(`Error: ${(err as Error).message}`);
    }
  };

  const handleAddRole = async (e: React.FormEvent) => {
    e.preventDefault();
    setCatalogStatus(null);
    try {
      const payload = {
        ...roleForm,
        ats_keywords: roleForm.ats_keywords.split(",").map((s) => s.trim()).filter(Boolean),
        required_skills: roleForm.ats_keywords.split(",").map((s) => s.trim()).filter(Boolean),
      };
      const res = await post<any>("/api/ops/catalog/role", payload);
      setCatalogStatus(`Success: Job Role ${res.role} added under ${res.domain}!`);
      setRoleForm((prev) => ({ ...prev, name: "", description: "" }));
    } catch (err) {
      setCatalogStatus(`Error: ${(err as Error).message}`);
    }
  };

  const runTestQuiz = async () => {
    setTestLoading(true);
    try {
      const res = await post<any>("/api/ops/test/quiz", { topic: testTopic, difficulty: testDiff, count: 5 });
      setTestQuizResult(res);
    } catch (e) {
      setTestQuizResult({ error: (e as Error).message });
    } finally {
      setTestLoading(false);
    }
  };

  const runTestProctor = async (breachType: string) => {
    setTestLoading(true);
    try {
      const payload = {
        faces_detected: breachType === "multi" ? 2 : breachType === "noface" ? 0 : 1,
        tab_switches: breachType === "tabs" ? 3 : 0,
        background_speech: breachType === "speech",
      };
      const res = await post<any>("/api/ops/test/proctor", payload);
      setTestProctorResult(res);
    } catch (e) {
      setTestProctorResult({ error: (e as Error).message });
    } finally {
      setTestLoading(false);
    }
  };

  const runTestAi = async () => {
    setTestLoading(true);
    try {
      const res = await post<any>("/api/ops/test/ai", {});
      setTestAiResult(res);
    } catch (e) {
      setTestAiResult({ error: (e as Error).message });
    } finally {
      setTestLoading(false);
    }
  };

  const filteredStudents = useMemo(() => {
    if (!data?.students) return [];
    if (!userSearchTerm) return data.students;
    const term = userSearchTerm.toLowerCase();
    return data.students.filter(
      (s) =>
        String(s.name).toLowerCase().includes(term) ||
        String(s.username).toLowerCase().includes(term) ||
        String(s.email).toLowerCase().includes(term)
    );
  }, [data?.students, userSearchTerm]);

  if (denied) {
    return (
      <main className="grid min-h-screen place-items-center px-6 text-center">
        <div>
          <p className="display text-5xl">404</p>
          <p className="mt-2 text-sm text-muted">This page could not be found.</p>
          <Link href="/" className="btn-ghost mt-6">
            Go home
          </Link>
        </div>
      </main>
    );
  }

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-8 space-y-6">
      <PageHeader
        eyebrow="Platform Console"
        title="Operations &amp; Control Center"
        lead="Manage the persistent question bank, curated GitHub repositories, career catalog, inspect student audit logs, run zero-credential feature tests, and monitor database health."
      />

      {error && <ErrorNote message={error} />}

      {/* Primary Metrics Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
        <div className="card p-4">
          <p className="eyebrow">Students</p>
          <p className="mt-1 font-display text-2xl font-semibold">{data?.totals?.students ?? "—"}</p>
          <p className="text-[11px] text-muted">{data?.totals?.verified ?? 0} verified</p>
        </div>
        <div className="card p-4">
          <p className="eyebrow">Live Sessions</p>
          <p className="mt-1 font-display text-2xl font-semibold">{data?.totals?.live_sessions ?? "—"}</p>
          <p className="text-[11px] text-muted">Active device sessions</p>
        </div>
        <div className="card p-4">
          <p className="eyebrow">Question Bank</p>
          <p className="mt-1 font-display text-2xl font-semibold">{data?.totals?.bank_questions ?? "—"}</p>
          <p className="text-[11px] text-muted">Vetted MCQs in CSV</p>
        </div>
        <div className="card p-4">
          <p className="eyebrow">Quizzes Attempted</p>
          <p className="mt-1 font-display text-2xl font-semibold">{data?.totals?.quiz_attempts ?? "—"}</p>
          <p className="text-[11px] text-muted">Lifetime submissions</p>
        </div>
        <div className="card p-4">
          <p className="eyebrow">Database Size</p>
          <p className="mt-1 font-display text-2xl font-semibold">{data?.totals?.db_size_mb ?? "—"} MB</p>
          <p className="text-[11px] text-muted">SQLite store</p>
        </div>
        <div className="card p-4 flex flex-col justify-between">
          <div>
            <p className="eyebrow">Mailer</p>
            <p className="mt-1 text-xs font-semibold text-ink truncate">prajwalparish@gmail.com</p>
          </div>
          <button type="button" className="btn-ghost text-[11px] py-1 mt-2" onClick={handleVacuumDb} disabled={busy}>
            <Database size={12} /> {busy ? "Optimizing..." : "Vacuum DB"}
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex border-b border-hair overflow-x-auto gap-2">
        <button
          type="button"
          onClick={() => setActiveTab("overview")}
          className={`flex items-center gap-2 border-b-2 px-3.5 py-2.5 text-sm font-medium transition-colors ${
            activeTab === "overview" ? "border-ink font-semibold text-ink" : "border-transparent text-muted hover:text-ink"
          }`}
        >
          <Activity size={15} /> Overview &amp; Health
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("user")}
          className={`flex items-center gap-2 border-b-2 px-3.5 py-2.5 text-sm font-medium transition-colors ${
            activeTab === "user" ? "border-ink font-semibold text-ink" : "border-transparent text-muted hover:text-ink"
          }`}
        >
          <Users size={15} /> User Inspector &amp; Logs
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("questions")}
          className={`flex items-center gap-2 border-b-2 px-3.5 py-2.5 text-sm font-medium transition-colors ${
            activeTab === "questions" ? "border-ink font-semibold text-ink" : "border-transparent text-muted hover:text-ink"
          }`}
        >
          <ListChecks size={15} /> Question Bank (.CSV)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("repos")}
          className={`flex items-center gap-2 border-b-2 px-3.5 py-2.5 text-sm font-medium transition-colors ${
            activeTab === "repos" ? "border-ink font-semibold text-ink" : "border-transparent text-muted hover:text-ink"
          }`}
        >
          <FolderGit2 size={15} /> GitHub Repos
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("catalog")}
          className={`flex items-center gap-2 border-b-2 px-3.5 py-2.5 text-sm font-medium transition-colors ${
            activeTab === "catalog" ? "border-ink font-semibold text-ink" : "border-transparent text-muted hover:text-ink"
          }`}
        >
          <Briefcase size={15} /> Domains &amp; Roles
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("playground")}
          className={`flex items-center gap-2 border-b-2 px-3.5 py-2.5 text-sm font-medium transition-colors ${
            activeTab === "playground" ? "border-ink font-semibold text-ink" : "border-transparent text-muted hover:text-ink"
          }`}
        >
          <Play size={15} /> Zero-Credentials Playground
        </button>
      </div>

      {/* TAB 1: OVERVIEW & HEALTH */}
      {activeTab === "overview" && (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Live Students */}
            <section className="card space-y-3">
              <h2 className="text-sm font-semibold flex items-center gap-2">
                <Users size={15} /> Registered Students ({data?.students?.length ?? 0})
              </h2>
              <div className="max-h-72 overflow-y-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="border-b border-hair text-muted">
                      <th className="py-2">Student</th>
                      <th className="py-2">Target Role</th>
                      <th className="py-2">Quizzes</th>
                      <th className="py-2">Signed In</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data?.students?.map((s, i) => (
                      <tr key={i} className="border-b border-hair/50 hover:bg-surface/50">
                        <td className="py-2">
                          <button
                            type="button"
                            className="font-medium text-ink hover:underline text-left"
                            onClick={() => {
                              setSelectedUser(String(s.username));
                              setActiveTab("user");
                              loadUserDetails(String(s.username));
                            }}
                          >
                            {String(s.name)}
                          </button>
                          <p className="text-[10px] text-muted">@{String(s.username)}</p>
                        </td>
                        <td className="py-2 font-mono text-[11px]">{String(s.role)}</td>
                        <td className="py-2 font-mono text-[11px]">{String(s.quizzes || 0)}</td>
                        <td className="py-2 text-[11px] text-muted">{time(s.last_sign_in)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* AI Providers & Tokens */}
            <section className="card space-y-3">
              <h2 className="text-sm font-semibold flex items-center gap-2">
                <Cpu size={15} /> AI Providers &amp; Token Telemetry
              </h2>
              <div className="space-y-2">
                {data?.providers?.map((p: any, i) => (
                  <div key={i} className="flex items-center justify-between rounded-xl border border-hair p-3 text-xs">
                    <div>
                      <span className="font-semibold text-ink uppercase tracking-wide">{p.provider}</span>
                      <p className="text-muted text-[11px]">Model: {p.model || "Default"}</p>
                    </div>
                    <Badge state={p.configured ? "ok" : "todo"}>{p.configured ? "Configured" : "Missing Key"}</Badge>
                  </div>
                ))}
              </div>

              <h3 className="text-xs font-semibold text-muted uppercase tracking-wider pt-2">Agent Call Breakdown</h3>
              <div className="max-h-40 overflow-y-auto">
                <table className="w-full text-xs text-left font-mono">
                  <thead>
                    <tr className="border-b border-hair text-muted">
                      <th className="py-1">Agent</th>
                      <th className="py-1">Calls</th>
                      <th className="py-1">Rejections</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data?.ai_usage?.map((u, i) => (
                      <tr key={i} className="border-b border-hair/40">
                        <td className="py-1 font-medium">{String(u.agent || u.name)}</td>
                        <td className="py-1">{String(u.calls || u.total_calls || 0)}</td>
                        <td className="py-1">{String(u.rejections || 0)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          {/* Database & System Info */}
          <section className="card">
            <h2 className="text-sm font-semibold flex items-center gap-2 mb-3">
              <Database size={15} /> Database Store &amp; Table Breakdown
            </h2>
            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6 font-mono text-xs">
              {Object.entries(data?.db_stats?.tables ?? {}).map(([tbl, count]) => (
                <div key={tbl} className="rounded-xl border border-hair p-3 bg-surface/30">
                  <p className="text-[10px] text-muted uppercase">{tbl}</p>
                  <p className="text-base font-semibold text-ink mt-1">{count}</p>
                </div>
              ))}
            </div>
            <p className="mt-3 text-xs text-muted">File: {data?.db_stats?.path}</p>
          </section>
        </div>
      )}

      {/* TAB 2: USER INSPECTOR & LOGS */}
      {activeTab === "user" && (
        <div className="space-y-6">
          <section className="card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-semibold flex items-center gap-2">
                <Search size={15} /> Select or Search Student
              </h2>
              <input
                className="input max-w-xs text-xs"
                placeholder="Filter by name, username or email..."
                value={userSearchTerm}
                onChange={(e) => setUserSearchTerm(e.target.value)}
              />
            </div>

            <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto pt-1">
              {filteredStudents.map((s, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => {
                    setSelectedUser(String(s.username));
                    loadUserDetails(String(s.username));
                  }}
                  className={`rounded-full px-3 py-1 text-xs transition-colors ${
                    selectedUser === s.username
                      ? "bg-ink font-semibold text-bg"
                      : "border border-hair text-muted hover:text-ink hover:border-line"
                  }`}
                >
                  {String(s.name)} (@{String(s.username)})
                </button>
              ))}
            </div>
          </section>

          {userLoading && <Loading label="Loading student logs and devices..." />}

          {userDetails && (
            <div className="space-y-6">
              {/* Profile Card */}
              <div className="card grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <p className="eyebrow">Name &amp; Username</p>
                  <p className="text-sm font-semibold text-ink mt-0.5">{String(userDetails.student.name)}</p>
                  <p className="text-xs text-muted font-mono">@{String(userDetails.student.username)}</p>
                </div>
                <div>
                  <p className="eyebrow">Email &amp; Status</p>
                  <p className="text-xs font-mono text-ink mt-0.5">{String(userDetails.student.email)}</p>
                  <Badge state={userDetails.student.email_verified ? "ok" : "todo"}>
                    {userDetails.student.email_verified ? "Verified" : "Unverified"}
                  </Badge>
                </div>
                <div>
                  <p className="eyebrow">Target Role</p>
                  <p className="text-sm font-semibold text-ink mt-0.5">{String(userDetails.student.target_role)}</p>
                  <p className="text-[11px] text-muted">Created: {time(userDetails.student.created_at)}</p>
                </div>
                <div>
                  <p className="eyebrow">Organization</p>
                  <p className="text-xs text-ink mt-0.5">{String(userDetails.student.org_name || "Individual Student")}</p>
                </div>
              </div>

              {/* Devices & Sessions */}
              <section className="card space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted flex items-center gap-1.5">
                  <Laptop size={14} /> Signed-In Devices &amp; Sessions ({userDetails.sessions.length})
                </h3>
                <div className="space-y-2">
                  {userDetails.sessions.length === 0 ? (
                    <p className="text-xs text-muted">No active sessions.</p>
                  ) : (
                    userDetails.sessions.map((sess, i) => (
                      <div key={i} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-hair p-3 text-xs">
                        <div>
                          <span className="font-semibold text-ink">{String(sess.browser)} on {String(sess.os)}</span>
                          <p className="text-muted text-[11px] font-mono mt-0.5">IP: {String(sess.ip)} · Location: {String(sess.location || "Local network")}</p>
                        </div>
                        <div className="text-right text-[11px] text-muted">
                          <p>Signed in: {time(sess.created_at)}</p>
                          <p>Last seen: {time(sess.last_seen)}</p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </section>

              {/* Auth Events Trail */}
              <section className="card space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted flex items-center gap-1.5">
                  <Activity size={14} /> Authentication &amp; Security Logs ({userDetails.events.length})
                </h3>
                <div className="max-h-56 overflow-y-auto">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="border-b border-hair text-muted">
                        <th className="py-1.5">Timestamp</th>
                        <th className="py-1.5">Event Kind</th>
                        <th className="py-1.5">IP / Device</th>
                        <th className="py-1.5">Details</th>
                      </tr>
                    </thead>
                    <tbody>
                      {userDetails.events.map((ev, i) => (
                        <tr key={i} className="border-b border-hair/50 font-mono">
                          <td className="py-1.5 text-muted">{time(ev.at)}</td>
                          <td className="py-1.5 font-semibold text-ink">{String(ev.kind)}</td>
                          <td className="py-1.5 text-muted">{String(ev.ip)} ({String(ev.os || "Device")})</td>
                          <td className="py-1.5 text-muted truncate max-w-xs">{String(ev.detail || "—")}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Quiz History & Proctor Breaches */}
              <section className="card space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted flex items-center gap-1.5">
                  <ListChecks size={14} /> Quiz History &amp; Proctoring Logs ({userDetails.quizzes.length})
                </h3>
                <div className="max-h-56 overflow-y-auto">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="border-b border-hair text-muted">
                        <th className="py-1.5">Attempted At</th>
                        <th className="py-1.5">Domain</th>
                        <th className="py-1.5">Score</th>
                        <th className="py-1.5">Proctor Notes</th>
                      </tr>
                    </thead>
                    <tbody>
                      {userDetails.quizzes.map((qz, i) => (
                        <tr key={i} className="border-b border-hair/50">
                          <td className="py-1.5 text-muted font-mono">{time(qz.attempted_at)}</td>
                          <td className="py-1.5 font-medium">{String(qz.domain)}</td>
                          <td className="py-1.5 font-mono font-semibold text-ink">{String(qz.score)} / {String(qz.total_questions)} ({String(qz.percentage)}%)</td>
                          <td className="py-1.5 text-muted">{String(qz.notes || "Clean run / No breaches")}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Uploaded Certificates */}
              <section className="card space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted flex items-center gap-1.5">
                  <Award size={14} /> Uploaded Certificates ({userDetails.certificates.length})
                </h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  {userDetails.certificates.map((c, i) => (
                    <div key={i} className="rounded-xl border border-hair p-3 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-ink">{String(c.title)}</span>
                        <Badge state="info">{String(c.kind)}</Badge>
                      </div>
                      <p className="text-[11px] text-muted mt-1">{String(c.issuer || "Self")} · {String(c.issued_date || "Certified")}</p>
                      {Boolean(c.skills) && <p className="text-[10px] text-muted mt-1 font-mono">Skills: {String(c.skills)}</p>}
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: QUESTION BANK (.CSV & ADD) */}
      {activeTab === "questions" && (
        <div className="space-y-6">
          {qStatus && (
            <p className="rounded-xl border border-hair p-3 text-xs font-medium bg-surface/50">
              {qStatus}
            </p>
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Bulk CSV Upload */}
            <section className="card space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold flex items-center gap-2">
                    <FileSpreadsheet size={16} /> Bulk Question CSV Import
                  </h2>
                  <p className="text-xs text-muted mt-0.5">Import batches of multiple-choice questions in standardized CSV format.</p>
                </div>
                <a
                  href="/api/ops/questions/csv-template"
                  className="btn-ghost text-xs flex items-center gap-1.5"
                  download="mcq_bank_template.csv"
                >
                  <Download size={13} /> CSV Template
                </a>
              </div>

              <form onSubmit={handleUploadCsv} className="space-y-4 pt-2">
                <input
                  type="file"
                  accept=".csv"
                  className="input file:mr-3 file:py-1 file:px-3 file:rounded-md file:border-0 file:bg-surface file:text-xs"
                  onChange={(e) => setCsvFile(e.target.files?.[0] || null)}
                  required
                />
                <button type="submit" className="btn-ink text-xs" disabled={!csvFile}>
                  <FileUp size={14} /> Upload &amp; Append Questions
                </button>
              </form>
            </section>

            {/* Single Question Add */}
            <section className="card space-y-4">
              <h2 className="text-sm font-semibold flex items-center gap-2">
                <Plus size={16} /> Add Single Question
              </h2>

              <form onSubmit={handleAddQuestion} className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="label">Topic</label>
                    <input
                      className="input text-xs"
                      value={qForm.topic}
                      onChange={(e) => setQForm({ ...qForm, topic: e.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <label className="label">Difficulty</label>
                    <select
                      className="input text-xs"
                      value={qForm.difficulty}
                      onChange={(e) => setQForm({ ...qForm, difficulty: e.target.value })}
                    >
                      <option value="easy">Easy</option>
                      <option value="medium">Medium</option>
                      <option value="hard">Hard</option>
                    </select>
                  </div>
                  <div>
                    <label className="label">Correct Option</label>
                    <select
                      className="input text-xs"
                      value={qForm.correct_option}
                      onChange={(e) => setQForm({ ...qForm, correct_option: e.target.value })}
                    >
                      <option value="A">A</option>
                      <option value="B">B</option>
                      <option value="C">C</option>
                      <option value="D">D</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="label">Question Text</label>
                  <textarea
                    className="input min-h-16 text-xs"
                    placeholder="Enter the question..."
                    value={qForm.question}
                    onChange={(e) => setQForm({ ...qForm, question: e.target.value })}
                    required
                  />
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
                  <input
                    className="input text-xs"
                    placeholder="Option A"
                    value={qForm.option_a}
                    onChange={(e) => setQForm({ ...qForm, option_a: e.target.value })}
                    required
                  />
                  <input
                    className="input text-xs"
                    placeholder="Option B"
                    value={qForm.option_b}
                    onChange={(e) => setQForm({ ...qForm, option_b: e.target.value })}
                    required
                  />
                  <input
                    className="input text-xs"
                    placeholder="Option C"
                    value={qForm.option_c}
                    onChange={(e) => setQForm({ ...qForm, option_c: e.target.value })}
                    required
                  />
                  <input
                    className="input text-xs"
                    placeholder="Option D"
                    value={qForm.option_d}
                    onChange={(e) => setQForm({ ...qForm, option_d: e.target.value })}
                    required
                  />
                </div>

                <div>
                  <label className="label">Explanation</label>
                  <input
                    className="input text-xs"
                    placeholder="Why this answer is correct..."
                    value={qForm.explanation}
                    onChange={(e) => setQForm({ ...qForm, explanation: e.target.value })}
                  />
                </div>

                <button type="submit" className="btn-primary text-xs">
                  <Plus size={14} /> Add Question to Bank
                </button>
              </form>
            </section>
          </div>
        </div>
      )}

      {/* TAB 4: GITHUB REPOSITORIES */}
      {activeTab === "repos" && (
        <div className="space-y-6">
          {repoStatus && <p className="rounded-xl border border-hair p-3 text-xs bg-surface/50 font-medium">{repoStatus}</p>}

          <section className="card space-y-4 max-w-2xl">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <FolderGit2 size={16} /> Add GitHub Repository to Study Library
            </h2>
            <p className="text-xs text-muted">Tag real open-source repositories to target domains and topics for student project practice.</p>

            <form onSubmit={handleAddRepo} className="space-y-4 pt-2">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="label">GitHub Repo (owner/repo)</label>
                  <input
                    className="input text-xs"
                    placeholder="e.g. facebook/react"
                    value={repoForm.repo}
                    onChange={(e) => setRepoForm({ ...repoForm, repo: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <label className="label">Category</label>
                  <select
                    className="input text-xs"
                    value={repoForm.category}
                    onChange={(e) => setRepoForm({ ...repoForm, category: e.target.value })}
                  >
                    <option value="system-design">System Design</option>
                    <option value="frontend">Frontend &amp; UI</option>
                    <option value="backend">Backend &amp; APIs</option>
                    <option value="data-ai">Data &amp; AI</option>
                    <option value="security">Cybersecurity</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="label">Why practice with this repository?</label>
                <textarea
                  className="input min-h-16 text-xs"
                  placeholder="Explain the architectural lessons, design patterns, or hands-on practice..."
                  value={repoForm.why}
                  onChange={(e) => setRepoForm({ ...repoForm, why: e.target.value })}
                  required
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="label">Estimated Hours</label>
                  <input
                    type="number"
                    className="input text-xs"
                    value={repoForm.hours}
                    onChange={(e) => setRepoForm({ ...repoForm, hours: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label className="label">Topics (comma-separated)</label>
                  <input
                    className="input text-xs"
                    value={repoForm.topics}
                    onChange={(e) => setRepoForm({ ...repoForm, topics: e.target.value })}
                  />
                </div>
                <div>
                  <label className="label">Skills (comma-separated)</label>
                  <input
                    className="input text-xs"
                    value={repoForm.skills}
                    onChange={(e) => setRepoForm({ ...repoForm, skills: e.target.value })}
                  />
                </div>
              </div>

              <button type="submit" className="btn-ink text-xs">
                <Plus size={14} /> Register Repository in Library
              </button>
            </form>
          </section>
        </div>
      )}

      {/* TAB 5: DOMAINS & ROLES */}
      {activeTab === "catalog" && (
        <div className="space-y-6">
          {catalogStatus && <p className="rounded-xl border border-hair p-3 text-xs bg-surface/50 font-medium">{catalogStatus}</p>}

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Add Domain */}
            <section className="card space-y-4">
              <h2 className="text-sm font-semibold flex items-center gap-2">
                <Globe size={16} /> Register Career Domain
              </h2>
              <form onSubmit={handleAddDomain} className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="label">Domain ID (lowercase slug)</label>
                    <input
                      className="input text-xs"
                      placeholder="e.g. aerospace, fintech"
                      value={domainForm.id}
                      onChange={(e) => setDomainForm({ ...domainForm, id: e.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <label className="label">Domain Display Name</label>
                    <input
                      className="input text-xs"
                      placeholder="e.g. Aerospace Engineering"
                      value={domainForm.name}
                      onChange={(e) => setDomainForm({ ...domainForm, name: e.target.value })}
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="label">Description</label>
                  <input
                    className="input text-xs"
                    placeholder="Brief description of the field..."
                    value={domainForm.description}
                    onChange={(e) => setDomainForm({ ...domainForm, description: e.target.value })}
                  />
                </div>

                <div>
                  <label className="label">Syllabus Topics (comma-separated)</label>
                  <input
                    className="input text-xs"
                    value={domainForm.topics}
                    onChange={(e) => setDomainForm({ ...domainForm, topics: e.target.value })}
                  />
                </div>

                <button type="submit" className="btn-primary text-xs">
                  <Plus size={14} /> Add Domain
                </button>
              </form>
            </section>

            {/* Add Role */}
            <section className="card space-y-4">
              <h2 className="text-sm font-semibold flex items-center gap-2">
                <Briefcase size={16} /> Add Job Role to Domain
              </h2>
              <form onSubmit={handleAddRole} className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="label">Target Domain ID</label>
                    <input
                      className="input text-xs"
                      placeholder="e.g. cs, law, mech"
                      value={roleForm.domain_id}
                      onChange={(e) => setRoleForm({ ...roleForm, domain_id: e.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <label className="label">Job Role Name</label>
                    <input
                      className="input text-xs"
                      placeholder="e.g. Cyber Threat Analyst"
                      value={roleForm.name}
                      onChange={(e) => setRoleForm({ ...roleForm, name: e.target.value })}
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="label">ATS Keywords &amp; Required Skills</label>
                  <input
                    className="input text-xs"
                    value={roleForm.ats_keywords}
                    onChange={(e) => setRoleForm({ ...roleForm, ats_keywords: e.target.value })}
                  />
                </div>

                <button type="submit" className="btn-ink text-xs">
                  <Plus size={14} /> Add Job Role
                </button>
              </form>
            </section>
          </div>
        </div>
      )}

      {/* TAB 6: ZERO-CREDENTIALS TESTING PLAYGROUND */}
      {activeTab === "playground" && (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-3">
            {/* Quiz Generation Simulator */}
            <section className="card space-y-3">
              <h2 className="text-sm font-semibold flex items-center gap-2">
                <Play size={15} /> Instant Quiz Generator Test
              </h2>
              <p className="text-xs text-muted">Test generating and pulling MCQs randomly without student credentials.</p>

              <div className="space-y-2 pt-2">
                <input
                  className="input text-xs"
                  placeholder="Topic (e.g. Aptitude, Python)"
                  value={testTopic}
                  onChange={(e) => setTestTopic(e.target.value)}
                />
                <select
                  className="input text-xs"
                  value={testDiff}
                  onChange={(e) => setTestDiff(e.target.value)}
                >
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
                <button type="button" className="btn-primary text-xs w-full" onClick={runTestQuiz} disabled={testLoading}>
                  {testLoading ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />} Run Zero-Auth Quiz Test
                </button>
              </div>

              {testQuizResult && (
                <div className="rounded-xl border border-hair p-3 text-xs bg-surface/40 max-h-48 overflow-y-auto">
                  <pre className="font-mono text-[11px] whitespace-pre-wrap">{JSON.stringify(testQuizResult, null, 2)}</pre>
                </div>
              )}
            </section>

            {/* Proctoring Simulator */}
            <section className="card space-y-3">
              <h2 className="text-sm font-semibold flex items-center gap-2">
                <ShieldCheck size={15} /> Proctoring Sensor Simulator
              </h2>
              <p className="text-xs text-muted">Simulate webcam audit triggers and strike thresholds.</p>

              <div className="grid grid-cols-2 gap-2 pt-2">
                <button type="button" className="btn-ghost text-xs" onClick={() => runTestProctor("clean")}>
                  Test Clean (1 Face)
                </button>
                <button type="button" className="btn-ghost text-xs text-bad" onClick={() => runTestProctor("noface")}>
                  Test No Face
                </button>
                <button type="button" className="btn-ghost text-xs text-bad" onClick={() => runTestProctor("multi")}>
                  Test Multi Faces
                </button>
                <button type="button" className="btn-ghost text-xs text-bad" onClick={() => runTestProctor("tabs")}>
                  Test 3 Tab Switches
                </button>
              </div>

              {testProctorResult && (
                <div className="rounded-xl border border-hair p-3 text-xs bg-surface/40">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-ink">Rating:</span>
                    <Badge state={testProctorResult.breached ? "bad" : "ok"}>{testProctorResult.integrity_rating}</Badge>
                  </div>
                  {testProctorResult.flags?.length > 0 && (
                    <p className="text-[11px] text-bad mt-1 font-mono">Flags: {testProctorResult.flags.join(", ")}</p>
                  )}
                </div>
              )}
            </section>

            {/* Live AI Ping */}
            <section className="card space-y-3">
              <h2 className="text-sm font-semibold flex items-center gap-2">
                <Server size={15} /> AI Latency &amp; Token Ping
              </h2>
              <p className="text-xs text-muted">Test connection health to Groq, Gemini, and local Ollama.</p>

              <button type="button" className="btn-ink text-xs w-full mt-2" onClick={runTestAi} disabled={testLoading}>
                <Sparkles size={14} /> Ping AI Providers
              </button>

              {testAiResult && (
                <div className="rounded-xl border border-hair p-3 text-xs bg-surface/40">
                  <p className="font-semibold text-ink">Latency: {testAiResult.latency_ms} ms</p>
                  <p className="text-muted text-[11px]">Status: {testAiResult.status}</p>
                  <ul className="mt-2 space-y-1 text-[11px] text-muted">
                    {testAiResult.providers?.map((p: any) => (
                      <li key={p.provider} className="flex justify-between">
                        <span>{p.provider}</span>
                        <span>{p.configured ? "Ready" : "Offline"}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
