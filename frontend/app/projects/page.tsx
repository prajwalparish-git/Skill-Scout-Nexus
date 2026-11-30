"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  ExternalLink,
  FolderGit2,
  GitBranch,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { API, failure, get, post } from "@/lib/api";
import { useCandidate } from "@/lib/candidate";
import { Badge, Empty, ErrorNote, Loading, NeedsCandidate, PageHeader } from "@/components/ui";
import { SPRING_UI } from "@/lib/site";

interface Project {
  id: number;
  name: string;
  summary: string;
  tech: string;
  repo_url: string;
  status: string;
  readme: string;
  on_resume: boolean;
  updated_at?: string;
}

interface ProjectsResponse {
  has_project_space: boolean;
  projects: Project[];
  updates: Array<{ id: number; project_id: number; note: string; created_at: string }>;
  activity: Record<string, number>;
}

export default function ProjectsPage() {
  const { candidate, loading: candidateLoading } = useCandidate();
  const [data, setData] = useState<ProjectsResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [ghBusy, setGhBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // New project modal / form state
  const [showForm, setShowForm] = useState(false);
  const [ghUrl, setGhUrl] = useState("");
  const [name, setName] = useState("");
  const [repoUrl, setRepoUrl] = useState("");
  const [tech, setTech] = useState("");
  const [status, setStatus] = useState("Done");
  const [summary, setSummary] = useState("");
  const [readme, setReadme] = useState("");
  const [onResume, setOnResume] = useState(true);

  const candidateId = candidate?.id;

  const loadProjects = () => {
    if (!candidateId) return;
    get<ProjectsResponse>(`/api/projects/${candidateId}`)
      .then(setData)
      .catch((e: Error) => setError(e.message));
  };

  useEffect(() => {
    loadProjects();
  }, [candidateId]);

  async function handleImportGh() {
    if (!ghUrl.trim()) return;
    setGhBusy(true);
    setError(null);
    try {
      const res = await post<{
        name?: string;
        project_title?: string;
        tech?: string[];
        tech_stack?: string[];
        pitch?: string;
        one_line_pitch?: string;
        star_bullets?: string[];
        readme?: string;
      }>("/api/resume/github-import", { url: ghUrl });

      const title = res.project_title || res.name || "";
      const techList = res.tech_stack || res.tech || [];
      const pitch = res.one_line_pitch || res.pitch || "";
      const bullets = res.star_bullets || [];
      const combinedSummary = [pitch, ...bullets].filter(Boolean).join("\n");

      setName(title);
      setRepoUrl(ghUrl);
      setTech(techList.join(", "));
      setSummary(combinedSummary);
      setReadme(res.readme || "");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setGhBusy(false);
    }
  }

  async function handleCreateProject(e: React.FormEvent) {
    e.preventDefault();
    if (!candidateId) return;
    setBusy(true);
    setError(null);
    try {
      await post(`/api/projects/${candidateId}`, {
        name,
        summary,
        tech,
        repo_url: repoUrl,
        status,
        readme,
        on_resume: onResume,
      });
      setShowForm(false);
      setName("");
      setRepoUrl("");
      setTech("");
      setSummary("");
      setReadme("");
      setGhUrl("");
      loadProjects();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteProject(id: number) {
    if (!candidateId) return;
    try {
      const res = await fetch(`${API}/api/projects/${candidateId}/${id}`, {
        method: "DELETE",
      });
      if (!res.ok) throw await failure(res);
      loadProjects();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  if (candidateLoading) return <Loading label="Loading candidate..." />;
  if (!candidate) return <NeedsCandidate />;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <PageHeader
          eyebrow="Portfolio & Evidence"
          title="Project Space"
          lead="Manage your software projects, import intelligence directly from your GitHub repositories, and feature your best work on your generated resume."
        />
        <button
          type="button"
          onClick={() => setShowForm(!showForm)}
          className="btn-ink flex items-center gap-2"
        >
          <Plus size={16} aria-hidden />
          {showForm ? "Cancel" : "Add Project"}
        </button>
      </div>

      {showForm && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={SPRING_UI}
          className="panel p-6"
        >
          <div className="mb-6 rounded-xl border border-hair bg-surface p-4">
            <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
              <GitBranch size={16} /> Import from GitHub
            </h3>
            <p className="mt-1 text-xs text-muted">
              Paste a public GitHub repo link to auto-extract the project name, tech stack, and STAR bullet points.
            </p>
            <div className="mt-3 flex gap-2">
              <input
                type="url"
                placeholder="https://github.com/username/repository"
                value={ghUrl}
                onChange={(e) => setGhUrl(e.target.value)}
                className="input max-w-md"
              />
              <button
                type="button"
                disabled={ghBusy || !ghUrl}
                onClick={handleImportGh}
                className="btn-hair flex items-center gap-1.5"
              >
                {ghBusy ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
                Import
              </button>
            </div>
          </div>

          <form onSubmit={handleCreateProject} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-muted uppercase tracking-wider">
                  Project Name *
                </label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="input mt-1"
                  placeholder="e.g. Distributed Task Queue"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted uppercase tracking-wider">
                  Repository URL
                </label>
                <input
                  value={repoUrl}
                  onChange={(e) => setRepoUrl(e.target.value)}
                  className="input mt-1"
                  placeholder="https://github.com/..."
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-muted uppercase tracking-wider">
                  Technologies / Stack *
                </label>
                <input
                  required
                  value={tech}
                  onChange={(e) => setTech(e.target.value)}
                  className="input mt-1"
                  placeholder="Python, FastAPI, Redis, Docker"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted uppercase tracking-wider">
                  Status
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="input mt-1"
                >
                  <option value="Done">Done</option>
                  <option value="In progress">In progress</option>
                  <option value="Planned">Planned</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-muted uppercase tracking-wider">
                Summary / STAR Highlights
              </label>
              <textarea
                rows={3}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                className="input mt-1"
                placeholder="Key accomplishments, architectural decisions, and measurable outcomes..."
              />
            </div>

            <label className="flex items-center gap-2 text-sm text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={onResume}
                onChange={(e) => setOnResume(e.target.checked)}
                className="rounded border-hair"
              />
              <span>Include this project on your generated Resume</span>
            </label>

            {error && <ErrorNote message={error} />}

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="btn-ghost"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="btn-ink flex items-center gap-2"
              >
                {busy && <Loader2 size={16} className="animate-spin" />}
                Save Project
              </button>
            </div>
          </form>
        </motion.div>
      )}

      {data && data.projects.length > 0 ? (
        <div className="grid gap-6 md:grid-cols-2">
          {data.projects.map((p) => (
            <motion.div
              key={p.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={SPRING_UI}
              className="panel flex flex-col justify-between p-6"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-lg font-semibold text-ink">{p.name}</h3>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {p.tech.split(",").map((t) => (
                        <span
                          key={t.trim()}
                          className="rounded-md bg-surface px-2 py-0.5 font-mono text-[11px] text-muted"
                        >
                          {t.trim()}
                        </span>
                      ))}
                    </div>
                  </div>
                  <Badge state={p.status === "Done" ? "ok" : "info"}>
                    {p.status}
                  </Badge>
                </div>

                {p.summary && (
                  <p className="mt-4 whitespace-pre-line text-sm text-muted leading-relaxed">
                    {p.summary}
                  </p>
                )}
              </div>

              <div className="mt-6 flex items-center justify-between border-t border-hair pt-4 text-xs text-muted">
                <div className="flex items-center gap-3">
                  {p.repo_url && (
                    <a
                      href={p.repo_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 hover:text-ink"
                    >
                      <ExternalLink size={12} /> Repository
                    </a>
                  )}
                  {p.on_resume && (
                    <span className="inline-flex items-center gap-1 text-primary">
                      ✓ On Resume
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteProject(p.id)}
                  className="text-muted hover:text-bad transition-colors p-1"
                  aria-label="Delete project"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </motion.div>
          ))}
        </div>
      ) : (
        <Empty icon={FolderGit2}>
          No projects added yet. Document your personal or team projects or import directly from GitHub to build a standout portfolio.
        </Empty>
      )}
    </div>
  );
}
