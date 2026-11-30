"use client";

import { Suspense, useEffect, useId, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { Award, Check, Download, FileUp, Loader2, Plus, Sparkles, Trash2, Wand2 } from "lucide-react";
import { API, failure, get, post, qs, saveFile, type Ats, type Catalog, type RoleFit } from "@/lib/api";
import { useCatalog } from "@/lib/catalog";
import { useCandidate } from "@/lib/candidate";
import { Badge, ErrorNote, PageHeader, Ring } from "@/components/ui";
import { CONSENT_TEXT, SPRING_UI } from "@/lib/site";

type Edu = {
  degree: string;
  specialization: string;
  institution: string;
  status: string;
  start: string;
  end: string;
  score: string;
};
type Job = {
  title: string;
  company: string;
  type: string;
  location: string;
  start: string;
  end: string;
  current: boolean;
  highlights: string;
};
type CertificateItem = {
  id: number;
  title: string;
  kind: "Course" | "Hackathon";
  issuer: string;
  issued_date: string;
  credential_id: string;
  skills: string;
  file_name: string;
  on_resume: boolean;
  created_at: string;
};

const NEW_EDU: Edu = { degree: "", specialization: "", institution: "", status: "Completed", start: "", end: "", score: "" };
const NEW_JOB: Job = { title: "", company: "", type: "Full-time", location: "", start: "", end: "", current: false, highlights: "" };
const JOB_TYPES = ["Full-time", "Internship", "Part-time", "Contract", "Freelance", "Apprenticeship"];
const FIT: Record<string, { state: "ok" | "info" | "warn"; text: string }> = {
  now: { state: "ok", text: "Your degree fits this role" },
  "on completion": { state: "info", text: "Your degree fits once completed" },
  "no match": { state: "warn", text: "None of your degrees fits this role" },
};

const SAMPLES = [
  { role: "Software Engineer", label: "Python Developer" },
  { role: "Backend Developer", label: "Java Backend" },
  { role: "Data Analyst & BI Specialist", label: "Data Analyst" },
] as const;

const STEPS = [
  ["contact", "Contact"],
  ["education", "Education"],
  ["experience", "Experience"],
  ["skills", "Skills"],
  ["projects", "Projects & Certs"],
] as const;

function StepTitle({ n, children, className = "" }: { n: number; children: React.ReactNode; className?: string }) {
  return (
    <h2 className={`flex items-center gap-3 font-display text-lg font-semibold tracking-tight ${className}`}>
      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-ink font-mono text-xs text-bg" aria-hidden>
        {n}
      </span>
      {children}
    </h2>
  );
}

function Labeled(props: { label: string; className?: string; children: (id: string) => React.ReactNode }) {
  const id = useId();
  return (
    <div className={props.className}>
      <label htmlFor={id} className="label">
        {props.label}
      </label>
      {props.children(id)}
    </div>
  );
}

function Field(props: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  required?: boolean;
  autoComplete?: string;
}) {
  return (
    <Labeled label={props.label}>
      {(id) => (
        <input
          id={id}
          className="input"
          type={props.type ?? "text"}
          value={props.value}
          placeholder={props.placeholder}
          required={props.required}
          aria-required={props.required || undefined}
          autoComplete={props.autoComplete}
          onChange={(e) => props.onChange(e.target.value)}
        />
      )}
    </Labeled>
  );
}

/** Certificates Management Hub: Upload Course & Hackathon credentials with file attachments and auto-sync to resume */
function CertificatesHub({ onSync }: { onSync?: () => void }) {
  const { candidate } = useCandidate();
  const [certs, setCerts] = useState<CertificateItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Form state
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<"Course" | "Hackathon">("Course");
  const [issuer, setIssuer] = useState("");
  const [issuedDate, setIssuedDate] = useState("");
  const [credentialId, setCredentialId] = useState("");
  const [skills, setSkills] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [onResume, setOnResume] = useState(true);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const candidateId = candidate?.id;

  const loadCerts = async () => {
    if (!candidateId) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/certificates/${candidateId}`);
      if (res.ok) {
        const data = await res.json();
        setCerts(data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCerts();
  }, [candidateId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!candidateId) return;
    if (!title.trim()) {
      setError("Please provide a certificate title.");
      return;
    }
    setError(null);
    setSuccess(null);
    setSubmitting(true);

    try {
      const formData = new FormData();
      formData.append("title", title.trim());
      formData.append("kind", kind);
      formData.append("issuer", issuer.trim());
      formData.append("issued_date", issuedDate.trim());
      formData.append("credential_id", credentialId.trim());
      formData.append("skills", skills.trim());
      formData.append("on_resume", String(onResume));
      if (file) {
        formData.append("file", file);
      }

      const res = await fetch(`/api/certificates/${candidateId}`, {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || "Failed to upload certificate");
      }

      setSuccess("Certificate uploaded and synced to your profile & resume!");
      setTitle("");
      setIssuer("");
      setIssuedDate("");
      setCredentialId("");
      setSkills("");
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      await loadCerts();
      if (onSync) onSync();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const toggleResume = async (certId: number, current: boolean) => {
    if (!candidateId) return;
    try {
      await fetch(`/api/certificates/${candidateId}/${certId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ on_resume: !current }),
      });
      setCerts((prev) =>
        prev.map((c) => (c.id === certId ? { ...c, on_resume: !current } : c))
      );
      if (onSync) onSync();
    } catch (err) {
      console.error(err);
    }
  };

  const deleteCert = async (certId: number) => {
    if (!candidateId) return;
    try {
      await fetch(`/api/certificates/${candidateId}/${certId}`, { method: "DELETE" });
      setCerts((prev) => prev.filter((c) => c.id !== certId));
      if (onSync) onSync();
    } catch (err) {
      console.error(err);
    }
  };

  if (!candidate) {
    return (
      <div className="card text-center py-12">
        <Award size={32} className="mx-auto text-muted mb-3" />
        <p className="text-base font-semibold text-ink">Sign in to manage certificates</p>
        <p className="text-sm text-muted mt-1">Upload Course & Hackathon certificates to enrich your ATS resume and skill gaps.</p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Upload Form */}
      <section className="card space-y-4" aria-label="Upload certificate">
        <div className="flex items-center gap-3">
          <span className="grid h-8 w-8 place-items-center rounded-full bg-ink text-bg font-mono text-xs">
            <FileUp size={16} />
          </span>
          <div>
            <h2 className="font-display text-lg font-semibold">Upload Certificate or Achievement</h2>
            <p className="text-xs text-muted">Courses, licenses, or hackathon awards. Validated skills auto-sync to your ATS Resume.</p>
          </div>
        </div>

        {error && <ErrorNote message={error} />}
        {success && (
          <p className="rounded-xl border border-ok/30 bg-ok/[0.05] p-3 text-xs text-ok flex items-center gap-2">
            <Check size={14} /> {success}
          </p>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="label">Certificate / Achievement Title *</label>
              <input
                className="input"
                placeholder="e.g. AWS Certified Developer / Smart India Hackathon Winner"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="label">Type *</label>
              <select className="input" value={kind} onChange={(e) => setKind(e.target.value as "Course" | "Hackathon")}>
                <option value="Course">Course Certificate</option>
                <option value="Hackathon">Hackathon Achievement</option>
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="label">Issuing Platform / Organizer</label>
              <input
                className="input"
                placeholder="e.g. Coursera, IEEE, MLH, AWS"
                value={issuer}
                onChange={(e) => setIssuer(e.target.value)}
              />
            </div>
            <div>
              <label className="label">Month & Year</label>
              <input
                className="input"
                placeholder="e.g. Nov 2026"
                value={issuedDate}
                onChange={(e) => setIssuedDate(e.target.value)}
              />
            </div>
            <div>
              <label className="label">Credential ID or URL</label>
              <input
                className="input"
                placeholder="Optional ID or verification link"
                value={credentialId}
                onChange={(e) => setCredentialId(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="label">Skills Gained (comma-separated)</label>
            <input
              className="input"
              placeholder="e.g. Docker, Kubernetes, React, Python, System Design"
              value={skills}
              onChange={(e) => setSkills(e.target.value)}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Certificate File (PDF, PNG, JPG, DOCX, TXT - max 5MB)</label>
              <input
                ref={fileInputRef}
                type="file"
                className="input file:mr-3 file:py-1 file:px-3 file:rounded-md file:border-0 file:bg-surface file:text-xs file:font-semibold"
                accept=".pdf,.png,.jpg,.jpeg,.docx,.txt"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
              />
            </div>
            <div className="flex items-center gap-2 pt-6">
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={onResume}
                  onChange={(e) => setOnResume(e.target.checked)}
                  className="rounded accent-ink h-4 w-4"
                />
                <span>Include on my ATS Resume automatically</span>
              </label>
            </div>
          </div>

          <div className="pt-2">
            <button type="submit" className="btn-primary" disabled={submitting}>
              {submitting ? <Loader2 size={16} className="animate-spin" /> : <FileUp size={16} />}
              Upload Certificate &amp; Sync Resume
            </button>
          </div>
        </form>
      </section>

      {/* Uploaded Certificates List */}
      <section className="space-y-3" aria-label="Your certificates">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-base font-semibold">Your Uploaded Certificates ({certs.length})</h3>
          {loading && <span className="text-xs text-muted">Refreshing...</span>}
        </div>

        {certs.length === 0 ? (
          <div className="card text-center py-8 text-sm text-muted">
            No certificates uploaded yet. Use the form above to add your course or hackathon achievements.
          </div>
        ) : (
          <div className="grid gap-3">
            {certs.map((c) => (
              <div key={c.id} className="card flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-ink text-sm">{c.title}</span>
                    <Badge state={c.kind === "Course" ? "info" : "ok"}>{c.kind}</Badge>
                    {c.on_resume && <Badge state="todo">On Resume</Badge>}
                  </div>
                  <p className="text-xs text-muted mt-1">
                    {[c.issuer, c.issued_date, c.credential_id].filter(Boolean).join(" · ") || "Self-verified"}
                  </p>
                  {c.skills && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {c.skills.split(",").map((s) => s.trim()).filter(Boolean).map((s) => (
                        <span key={s} className="rounded-full bg-surface px-2 py-0.5 text-[11px] text-muted">
                          {s}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {c.file_name && (
                    <a
                      href={`/api/certificates/${candidateId}/${c.id}/file`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-ghost text-xs"
                      title="Download uploaded file"
                    >
                      <Download size={14} /> Download
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => toggleResume(c.id, c.on_resume)}
                    className="btn-ghost text-xs"
                    title={c.on_resume ? "Remove from ATS resume" : "Add to ATS resume"}
                  >
                    {c.on_resume ? "Remove from resume" : "Add to resume"}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteCert(c.id)}
                    className="btn-ghost text-xs text-bad hover:bg-bad/10"
                    title="Delete certificate"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function Builder() {
  const params = useSearchParams();
  const { catalog, error: catalogError } = useCatalog();
  const { candidate } = useCandidate();
  const [activeTab, setActiveTab] = useState<"builder" | "certificates">("builder");

  const [domainId, setDomainId] = useState(params.get("domain") ?? "cs");
  const [role, setRole] = useState(params.get("role") ?? "");
  const [contact, setContact] = useState({ full_name: "", email: "", phone: "", location: "", linkedin_url: "", github_url: "" });
  const [skills, setSkills] = useState<string[]>([]);
  const [extraSkills, setExtraSkills] = useState("");
  const [education, setEducation] = useState<Edu[]>([{ ...NEW_EDU }]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [project, setProject] = useState({ title: "", tech: "", desc: "" });
  const [certs, setCerts] = useState("");
  const [syncedCerts, setSyncedCerts] = useState<string[]>([]);
  const [ats, setAts] = useState<Ats | null>(null);
  const [fits, setFits] = useState<RoleFit[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfDone, setPdfDone] = useState(false);

  // Sync uploaded certificates from backend
  const loadSyncedCerts = async () => {
    if (!candidate?.id) return;
    try {
      const res = await fetch(`/api/certificates/${candidate.id}`);
      if (res.ok) {
        const list: CertificateItem[] = await res.json();
        setSyncedCerts(
          list
            .filter((c) => c.on_resume)
            .map((c) => `${c.title} (${c.issuer ? `${c.issuer}, ` : ""}${c.issued_date || "Certified"})`)
        );
      }
    } catch {
      // fallback
    }
  };

  useEffect(() => {
    loadSyncedCerts();
  }, [candidate?.id]);

  const domain = catalog?.domains.find((d) => d.id === domainId) ?? catalog?.domains[0];
  const roleInfo = domain?.roles.find((r) => r.name === role) ?? domain?.roles[0];
  useEffect(() => {
    if (domain && !domain.roles.some((r) => r.name === role)) setRole(domain.roles[0]?.name ?? "");
  }, [domain, role]);

  const body = useMemo(
    () => ({
      ...contact,
      role_name: roleInfo?.name ?? "",
      skills: [...skills, ...extraSkills.split(",").map((s) => s.trim()).filter(Boolean)],
      education,
      experience: jobs.map((j) => ({
        ...j,
        highlights: j.highlights.split("\n").map((h) => h.trim()).filter(Boolean),
      })),
      project_title: project.title,
      project_tech: project.tech,
      project_desc: project.desc,
      certifications: [
        ...syncedCerts,
        ...certs.split("\n").map((c) => c.trim()).filter(Boolean),
      ],
    }),
    [contact, roleInfo, skills, extraSkills, education, jobs, project, certs, syncedCerts],
  );

  useEffect(() => {
    if (!body.role_name) return;
    let current = true;
    const t = setTimeout(() => {
      post<Ats>("/api/resume/ats-score", body)
        .then((a) => current && setAts(a))
        .catch((e: Error) => current && setError(e.message));
    }, 250);
    return () => {
      current = false;
      clearTimeout(t);
    };
  }, [body]);

  const first = education[0];
  useEffect(() => {
    if (!first?.degree) return;
    let current = true;
    const t = setTimeout(() => {
      get<RoleFit[]>(`/api/roles-for-degree?${qs({ degree: first.degree, specialization: first.specialization, status: first.status })}`).then(
        (f) => current && setFits(f),
        () => current && setFits([]),
      );
    }, 200);
    return () => {
      current = false;
      clearTimeout(t);
    };
  }, [first?.degree, first?.specialization, first?.status]);

  async function downloadPdf() {
    setPdfBusy(true);
    setPdfDone(false);
    setError(null);
    try {
      const res = await fetch(`${API}/api/resume/download-pdf`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw await failure(res);
      const blob = await res.blob();
      saveFile(blob, res.headers.get("content-disposition"), `${(contact.full_name || "resume").toLowerCase().replace(/\s+/g, "-")}-ats.pdf`);
      setPdfDone(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPdfBusy(false);
    }
  }

  function loadSample(roleName: string, c: Catalog) {
    const found = c.domains.flatMap((d) => d.roles.map((r) => ({ domainId: d.id, role: r }))).find((x) => x.role.name === roleName);
    if (!found) return;
    const { domainId: did, role: r } = found;
    const sample = r.sample_projects[0];
    const degree = c.degrees.find((d) => /tech|engineering/i.test(d.name))?.code ?? c.degrees[0]?.code ?? "";
    setDomainId(did);
    setRole(r.name);
    setContact({
      full_name: "Demo Candidate",
      email: "demo@example.com",
      phone: "+91 98765 43210",
      location: "Bengaluru, India",
      linkedin_url: "https://linkedin.com/in/democandidate",
      github_url: "https://github.com/democandidate",
    });
    setSkills(r.ats_keywords.slice(0, 8));
    setExtraSkills("");
    setEducation([
      {
        degree,
        specialization: "Computer Science",
        institution: "National Institute of Technology",
        status: "Completed",
        start: "2022",
        end: "2026",
        score: "8.6 CGPA",
      },
    ]);
    setJobs([]);
    setProject({
      title: sample?.title ?? "Demo project",
      tech: sample?.tech ?? "Python, React, SQLite",
      desc: sample?.bullets?.join(" ") ?? "Built an end-to-end service with clean telemetry.",
    });
    setCerts("");
  }

  const score = ats?.score ?? 0;

  return (
    <>
      <PageHeader
        eyebrow="Resume & Skills Hub"
        title="ATS Resume Builder & Certificates"
        lead="Build an ATS-optimized resume for your target role, upload Course & Hackathon certificates, and track matched keywords."
      />

      {/* Tabs */}
      <div className="mb-6 flex border-b border-hair">
        <button
          type="button"
          onClick={() => setActiveTab("builder")}
          className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
            activeTab === "builder"
              ? "border-ink text-ink font-semibold"
              : "border-transparent text-muted hover:text-ink"
          }`}
        >
          <span>ATS Resume Builder</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("certificates")}
          className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
            activeTab === "certificates"
              ? "border-ink text-ink font-semibold"
              : "border-transparent text-muted hover:text-ink"
          }`}
        >
          <Award size={15} />
          <span>Certificates (Courses &amp; Hackathons)</span>
          {syncedCerts.length > 0 && (
            <span className="rounded-full bg-surface px-1.5 py-0.2 font-mono text-[10px] text-muted">
              {syncedCerts.length}
            </span>
          )}
        </button>
      </div>

      {activeTab === "certificates" ? (
        <CertificatesHub onSync={loadSyncedCerts} />
      ) : (
        <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
          <div className="space-y-6">
            <ErrorNote message={catalogError} />

            {catalog && (
              <div className="card surface-light" aria-label="Demo presets">
                <p className="eyebrow">Demo quick-start</p>
                <p className="mt-1 text-sm text-muted">
                  Fills every section below with a real role, its own keywords and a sample project from the catalog.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {SAMPLES.map((s) => (
                    <button key={s.role} type="button" className="btn-ghost" onClick={() => loadSample(s.role, catalog)}>
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <section className="card grid gap-4 sm:grid-cols-2" aria-label="Target role">
              <Labeled label="Career domain">
                {(id) => (
                  <select id={id} className="input" value={domain?.id ?? ""} onChange={(e) => setDomainId(e.target.value)}>
                    {catalog?.domains.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                )}
              </Labeled>
              <Labeled label="Target role">
                {(id) => (
                  <select id={id} className="input" value={roleInfo?.name ?? ""} onChange={(e) => setRole(e.target.value)}>
                    {domain?.roles.map((r) => (
                      <option key={r.name} value={r.name}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                )}
              </Labeled>
              {roleInfo && (
                <p className="text-sm text-muted sm:col-span-2">
                  {roleInfo.description} <span className="text-ink">Usual background: {roleInfo.recommended_degree}.</span>
                </p>
              )}
            </section>

            {/* 1. Contact */}
            <section id="contact" className="card scroll-mt-40 space-y-4" aria-label="Contact">
              <StepTitle n={1}>Contact</StepTitle>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Full name *" value={contact.full_name} onChange={(v) => setContact({ ...contact, full_name: v })} required />
                <Field label="Email" type="email" value={contact.email} onChange={(v) => setContact({ ...contact, email: v })} />
                <Field label="Phone" value={contact.phone} onChange={(v) => setContact({ ...contact, phone: v })} />
                <Field label="Location" value={contact.location} onChange={(v) => setContact({ ...contact, location: v })} />
                <Field label="LinkedIn URL" value={contact.linkedin_url} onChange={(v) => setContact({ ...contact, linkedin_url: v })} />
                <Field label="GitHub URL" value={contact.github_url} onChange={(v) => setContact({ ...contact, github_url: v })} />
              </div>
            </section>

            {/* 2. Education */}
            <section id="education" className="card scroll-mt-40 space-y-4" aria-label="Education">
              <StepTitle n={2}>Education</StepTitle>
              {education.map((e, i) => (
                <div key={i} className="grid gap-3 rounded-xl border border-hair p-4 sm:grid-cols-3">
                  <Labeled label="Degree">
                    {(id) => (
                      <select id={id} className="input" value={e.degree} onChange={(ev) => setEducation((arr) => arr.map((x, k) => (k === i ? { ...x, degree: ev.target.value } : x)))}>
                        <option value="">Select degree</option>
                        {catalog?.degrees.map((d) => (
                          <option key={d.code} value={d.code}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                    )}
                  </Labeled>
                  <Field label="Specialization" value={e.specialization} onChange={(v) => setEducation((arr) => arr.map((x, k) => (k === i ? { ...x, specialization: v } : x)))} />
                  <Field label="Institution" value={e.institution} onChange={(v) => setEducation((arr) => arr.map((x, k) => (k === i ? { ...x, institution: v } : x)))} />
                  <Labeled label="Status">
                    {(id) => (
                      <select id={id} className="input" value={e.status} onChange={(ev) => setEducation((arr) => arr.map((x, k) => (k === i ? { ...x, status: ev.target.value } : x)))}>
                        <option value="Completed">Completed</option>
                        <option value="Pursuing">Pursuing</option>
                      </select>
                    )}
                  </Labeled>
                  <Field label="Score / CGPA" value={e.score} onChange={(v) => setEducation((arr) => arr.map((x, k) => (k === i ? { ...x, score: v } : x)))} />
                  {education.length > 1 && (
                    <div className="flex items-end">
                      <button type="button" className="btn-ghost text-xs text-bad" onClick={() => setEducation((arr) => arr.filter((_, k) => k !== i))}>
                        <Trash2 size={14} /> Remove
                      </button>
                    </div>
                  )}
                </div>
              ))}
              <button type="button" className="btn-ghost text-xs" onClick={() => setEducation([...education, { ...NEW_EDU }])}>
                <Plus size={14} /> Add qualification
              </button>
            </section>

            {/* 3. Experience */}
            <section id="experience" className="card scroll-mt-40 space-y-4" aria-label="Experience">
              <StepTitle n={3}>Experience</StepTitle>
              {jobs.map((j, i) => (
                <div key={i} className="space-y-3 rounded-xl border border-hair p-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Job title" value={j.title} onChange={(v) => setJobs((arr) => arr.map((x, k) => (k === i ? { ...x, title: v } : x)))} />
                    <Field label="Company" value={j.company} onChange={(v) => setJobs((arr) => arr.map((x, k) => (k === i ? { ...x, company: v } : x)))} />
                  </div>
                  <Labeled label="Highlights (one per line)">
                    {(id) => (
                      <textarea
                        id={id}
                        className="input min-h-20"
                        value={j.highlights}
                        onChange={(e) => setJobs((arr) => arr.map((x, k) => (k === i ? { ...x, highlights: e.target.value } : x)))}
                      />
                    )}
                  </Labeled>
                  <button type="button" className="btn-ghost text-xs text-bad" onClick={() => setJobs((arr) => arr.filter((_, k) => k !== i))}>
                    <Trash2 size={14} /> Remove role
                  </button>
                </div>
              ))}
              <button type="button" className="btn-ghost text-xs" onClick={() => setJobs([...jobs, { ...NEW_JOB }])}>
                <Plus size={14} /> Add experience
              </button>
            </section>

            {/* 4. Skills */}
            <section id="skills" className="card scroll-mt-40 space-y-4" aria-label="Skills">
              <StepTitle n={4}>Skills</StepTitle>
              <p className="text-xs text-muted">Keywords recruiters scan for in this role. Pick those you can show.</p>
              <div className="flex flex-wrap gap-1.5">
                {roleInfo?.ats_keywords.map((k) => {
                  const on = skills.includes(k);
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setSkills((s) => (on ? s.filter((x) => x !== k) : [...s, k]))}
                      className={`rounded-full px-2.5 py-1 text-xs transition-colors ${
                        on ? "bg-ink text-bg font-semibold" : "border border-hair text-muted hover:text-ink hover:border-line"
                      }`}
                    >
                      {k}
                    </button>
                  );
                })}
              </div>
              <Field label="Additional skills (comma-separated)" value={extraSkills} onChange={setExtraSkills} placeholder="e.g. AWS, Docker, GraphQL" />
            </section>

            {/* 5. Projects & Certifications */}
            <section id="projects" className="card scroll-mt-40 space-y-4" aria-label="Projects and certifications">
              <StepTitle n={5}>Projects and Certifications</StepTitle>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Project title" value={project.title} onChange={(v) => setProject({ ...project, title: v })} />
                <Field label="Technologies used" value={project.tech} onChange={(v) => setProject({ ...project, tech: v })} />
              </div>
              <Labeled label="Project description">
                {(id) => (
                  <textarea
                    id={id}
                    className="input min-h-16"
                    value={project.desc}
                    onChange={(e) => setProject({ ...project, desc: e.target.value })}
                  />
                )}
              </Labeled>

              {syncedCerts.length > 0 && (
                <div className="rounded-xl border border-hair bg-surface/40 p-3">
                  <p className="text-xs font-semibold text-ink flex items-center gap-1.5">
                    <Award size={14} className="text-primary-ink" /> Synced from Certificates tab ({syncedCerts.length})
                  </p>
                  <ul className="mt-1.5 space-y-1 text-xs text-muted">
                    {syncedCerts.map((c, i) => (
                      <li key={i} className="flex items-center gap-1.5">
                        <Check size={12} className="text-ok" /> {c}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <Labeled label="Additional certifications (one per line)">
                {(id) => (
                  <textarea
                    id={id}
                    className="input min-h-16"
                    value={certs}
                    placeholder="e.g. AWS Solutions Architect&#10;Google Data Analytics Professional Certificate"
                    onChange={(e) => setCerts(e.target.value)}
                  />
                )}
              </Labeled>
            </section>
          </div>

          {/* ATS Score & Action Panel */}
          <aside className="space-y-4">
            <section className="card sticky top-24" aria-label="ATS score">
              <p className="eyebrow">ATS match</p>
              <div className="mt-2 flex items-center gap-4">
                <Ring value={score} label="Score" suffix=" out of 100" size={88} />
                <div className="min-w-0">
                  <p className="font-display text-2xl font-semibold">{score} / 100</p>
                  <p className="text-xs text-muted">
                    {score >= 80 ? "Strong match" : score >= 60 ? "Fair match" : "Weak match"}
                  </p>
                </div>
              </div>

              <h3 className="mt-4 text-xs font-semibold text-muted uppercase tracking-wider">
                Keywords found ({ats?.matched_keywords.length ?? 0})
              </h3>
              <div className="mt-1 flex flex-wrap gap-1">
                {ats?.matched_keywords.map((k) => (
                  <Badge key={k} state="ok">
                    {k}
                  </Badge>
                ))}
              </div>

              {!!ats?.missing_keywords.length && (
                <>
                  <h3 className="mt-3 text-xs font-semibold text-muted uppercase tracking-wider">
                    Missing Keywords ({ats.missing_keywords.length})
                  </h3>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {ats.missing_keywords.slice(0, 8).map((k) => (
                      <Badge key={k} state="todo">
                        {k}
                      </Badge>
                    ))}
                  </div>
                </>
              )}

              <button
                type="button"
                className="btn-primary mt-6 w-full"
                disabled={pdfBusy || !contact.full_name}
                onClick={downloadPdf}
              >
                {pdfBusy ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
                Download Resume PDF
              </button>
            </section>
          </aside>
        </div>
      )}
    </>
  );
}

export default function ResumeBuilderPage() {
  return (
    <Suspense>
      <Builder />
    </Suspense>
  );
}
