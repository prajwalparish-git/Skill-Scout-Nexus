"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { ArrowRight, CheckCircle2, FileText, Loader2, Target, UploadCloud, XCircle } from "lucide-react";
import { API, failure, get } from "@/lib/api";
import { useCatalog } from "@/lib/catalog";
import { useCandidate } from "@/lib/candidate";
import { Badge, ErrorNote, Loading, NeedsCandidate, PageHeader, Ring, Stat } from "@/components/ui";
import { CONSENT_TEXT, SPRING_UI } from "@/lib/site";

interface ScanAnalysis {
  target_role: string;
  match_percentage: number;
  matched_skills: string[];
  required_skills: string[];
  missing_gap_skills: string[];
  detected_stream?: string;
  extracted_text_length?: number;
  filename?: string;
  degree?: { code: string; name: string } | null;
}

interface SavedScanData {
  scan: {
    match_percentage: number;
    matched: string[];
    missing: string[];
  } | null;
  samples: string[];
  gaps: string[];
  gaps_source: string;
}

export default function ScannerPage() {
  const router = useRouter();
  const { catalog } = useCatalog();
  const { candidate, loading: candidateLoading } = useCandidate();
  const [source, setSource] = useState<"upload" | "sample">("upload");
  const [samples, setSamples] = useState<string[]>([]);
  const [selectedSample, setSelectedSample] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [targetRole, setTargetRole] = useState("");
  const [consent, setConsent] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<ScanAnalysis | null>(null);
  const [savedScan, setSavedScan] = useState<SavedScanData["scan"] | null>(null);

  const candidateId = candidate?.id;

  useEffect(() => {
    if (candidate?.target_role && !targetRole) {
      setTargetRole(candidate.target_role);
    }
  }, [candidate, targetRole]);

  useEffect(() => {
    if (!candidateId) return;
    get<SavedScanData>(`/api/scanner/latest/${candidateId}`)
      .then((res) => {
        setSamples(res.samples || []);
        if (res.samples?.length && !selectedSample) {
          setSelectedSample(res.samples[0]);
        }
        if (res.scan) {
          setSavedScan(res.scan);
        }
      })
      .catch((e: Error) => setError(e.message));
  }, [candidateId]);

  async function handleScan(e: React.FormEvent) {
    e.preventDefault();
    if (!candidateId) return;
    setBusy(true);
    setError(null);

    const formData = new FormData();
    formData.append("candidate_id", candidateId);
    formData.append("target_role", targetRole || candidate.target_role);

    if (source === "upload") {
      if (!file) {
        setError("Please choose a resume file to upload.");
        setBusy(false);
        return;
      }
      formData.append("file", file);
      formData.append("consent", consent ? "true" : "false");
    } else {
      if (!selectedSample) {
        setError("Please choose a sample resume.");
        setBusy(false);
        return;
      }
      formData.append("sample", selectedSample);
    }

    try {
      const res = await fetch(`${API}/api/scanner/scan`, {
        method: "POST",
        body: formData,
      });
      if (!res.ok) throw await failure(res);
      const data = await res.json();
      setAnalysis(data.analysis);
      setSavedScan({
        match_percentage: data.analysis.match_percentage,
        matched: data.analysis.matched_skills,
        missing: data.analysis.missing_gap_skills,
      });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (candidateLoading) return <Loading label="Loading candidate..." />;
  if (!candidate) return <NeedsCandidate />;

  const displayData = analysis
    ? {
        match: analysis.match_percentage,
        matched: analysis.matched_skills,
        missing: analysis.missing_gap_skills,
        total: analysis.required_skills?.length || 0,
        stream: analysis.detected_stream,
        degree: analysis.degree?.code || "Not found",
        file: analysis.filename,
      }
    : savedScan
      ? {
          match: savedScan.match_percentage,
          matched: savedScan.matched,
          missing: savedScan.missing,
          total: (savedScan.matched?.length || 0) + (savedScan.missing?.length || 0),
          stream: undefined,
          degree: "Saved profile",
          file: undefined,
        }
      : null;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Resume Diagnostic"
        title="Resume Scan & Skill Gaps"
        lead={`Evaluate your resume against ${candidate.target_role}: identify matched required skills, uncover missing skill gaps, and generate your custom weekly study roadmap.`}
      />

      <div className="panel p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-hair pb-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs uppercase tracking-wider text-muted">Scan Target Role:</span>
            <select
              className="input py-1 text-xs font-semibold max-w-xs"
              value={targetRole || candidate.target_role}
              onChange={(e) => setTargetRole(e.target.value)}
            >
              {catalog?.domains.map((d) => (
                <optgroup key={d.id} label={d.name}>
                  {d.roles.map((r) => (
                    <option key={r.name} value={r.name}>
                      {r.name} ({d.name})
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
          <Link href="/settings" className="text-xs text-muted hover:text-ink hover:underline">
            Manage Track in Settings &rarr;
          </Link>
        </div>

        <form onSubmit={handleScan} className="mt-6 space-y-6">
          <div className="flex gap-2 rounded-full border border-hair p-1 max-w-xs text-sm">
            <button
              type="button"
              className={`flex-1 rounded-full py-1.5 font-medium transition-colors ${
                source === "upload" ? "bg-ink text-bg" : "text-muted hover:text-ink"
              }`}
              onClick={() => setSource("upload")}
            >
              Upload file
            </button>
            <button
              type="button"
              className={`flex-1 rounded-full py-1.5 font-medium transition-colors ${
                source === "sample" ? "bg-ink text-bg" : "text-muted hover:text-ink"
              }`}
              onClick={() => setSource("sample")}
            >
              Use a sample
            </button>
          </div>

          {source === "upload" ? (
            <div className="space-y-4">
              <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-hair p-8 text-center transition-colors hover:border-ink/40 cursor-pointer">
                <UploadCloud size={32} className="text-muted" aria-hidden />
                <span className="mt-2 text-sm font-medium text-ink">
                  {file ? file.name : "Choose a PDF, DOCX, or TXT resume (up to 5 MB)"}
                </span>
                <span className="mt-1 text-xs text-muted">Click or drag & drop</span>
                <input
                  type="file"
                  accept=".pdf,.docx,.txt"
                  className="sr-only"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                />
              </label>

              <label className="flex items-start gap-2.5 text-xs text-muted">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-0.5 rounded border-hair"
                />
                <span>{CONSENT_TEXT}</span>
              </label>
            </div>
          ) : (
            <div className="space-y-2">
              <label htmlFor="sample-select" className="block text-sm font-medium text-ink">
                Select a benchmark sample resume
              </label>
              <select
                id="sample-select"
                value={selectedSample}
                onChange={(e) => setSelectedSample(e.target.value)}
                className="input max-w-md"
              >
                {samples.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          )}

          {error && <ErrorNote message={error} />}

          <button
            type="submit"
            disabled={busy}
            className="btn-ink flex items-center gap-2"
          >
            {busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Target size={16} aria-hidden />}
            {busy ? "Analyzing resume..." : "Scan resume"}
          </button>
        </form>
      </div>

      {displayData && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={SPRING_UI}
          className="space-y-6"
        >
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Role match" value={`${Math.round(displayData.match)}%`} />
            <Stat
              label="Required skills found"
              value={`${displayData.matched.length} of ${displayData.total}`}
            />
            <Stat label="Skill gaps" value={displayData.missing.length.toString()} />
            <Stat label="Qualification" value={displayData.degree} />
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            <div className="panel p-6">
              <div className="flex items-center gap-2 font-semibold text-ok pb-3 border-b border-hair">
                <CheckCircle2 size={18} aria-hidden />
                <span>Found in your resume ({displayData.matched.length})</span>
              </div>
              <ul className="mt-4 space-y-2">
                {displayData.matched.length > 0 ? (
                  displayData.matched.map((s) => (
                    <li key={s} className="flex items-center gap-2 text-sm text-ink">
                      <span className="h-1.5 w-1.5 rounded-full bg-ok" />
                      {s}
                    </li>
                  ))
                ) : (
                  <li className="text-sm text-muted">No required skills identified.</li>
                )}
              </ul>
            </div>

            <div className="panel p-6">
              <div className="flex items-center gap-2 font-semibold text-warn pb-3 border-b border-hair">
                <XCircle size={18} aria-hidden />
                <span>Missing: your skill gaps ({displayData.missing.length})</span>
              </div>
              <ul className="mt-4 space-y-2">
                {displayData.missing.length > 0 ? (
                  displayData.missing.map((s) => (
                    <li key={s} className="flex items-center gap-2 text-sm text-ink">
                      <span className="h-1.5 w-1.5 rounded-full bg-warn" />
                      {s}
                    </li>
                  ))
                ) : (
                  <li className="text-sm text-muted">None missing! Every required skill is named.</li>
                )}
              </ul>
            </div>
          </div>

          {displayData.missing.length > 0 && (
            <div className="flex justify-end">
              <Link href="/roadmap" className="btn-ink flex items-center gap-2">
                Build a 7-day roadmap for these gaps
                <ArrowRight size={16} aria-hidden />
              </Link>
            </div>
          )}
        </motion.div>
      )}
    </div>
  );
}
