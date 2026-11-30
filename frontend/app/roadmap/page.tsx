"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  CalendarDays,
  CheckCircle2,
  Circle,
  ExternalLink,
  Loader2,
  Plus,
  Sparkles,
} from "lucide-react";
import { get, post } from "@/lib/api";
import { useCandidate } from "@/lib/candidate";
import { Badge, Empty, ErrorNote, Loading, NeedsCandidate, PageHeader } from "@/components/ui";
import { SPRING_UI } from "@/lib/site";

interface DayPlan {
  day: number;
  focus_skill?: string;
  focus?: string;
  learning_objectives?: string[];
  micro_tasks?: string[];
  tasks?: string[];
  resources?: Array<{ title: string; url: string; resource_type?: string }>;
  free_resource?: string;
  free_resource_url?: string;
  practice_task?: string;
  estimated_hours?: number;
}

interface SavedRoadmap {
  week: number;
  plan: {
    week_no?: number;
    days: DayPlan[];
    target_skills?: string[];
  };
  done: string[];
}

interface RoadmapResponse {
  roadmaps: SavedRoadmap[];
  gaps: string[];
  gaps_source: string;
  role_skills: string[];
  next_week: number;
}

export default function RoadmapPage() {
  const { candidate, loading: candidateLoading } = useCandidate();
  const [data, setData] = useState<RoadmapResponse | null>(null);
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [activeWeek, setActiveWeek] = useState<number>(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const candidateId = candidate?.id;

  const loadData = () => {
    if (!candidateId) return;
    get<RoadmapResponse>(`/api/roadmap/${candidateId}`)
      .then((res) => {
        setData(res);
        if (res.roadmaps.length > 0) {
          setActiveWeek(res.roadmaps[res.roadmaps.length - 1].week);
        }
        const defaultSkills = res.gaps.length > 0 ? res.gaps.slice(0, 7) : res.role_skills.slice(0, 5);
        setSelectedSkills(defaultSkills);
      })
      .catch((e: Error) => setError(e.message));
  };

  useEffect(() => {
    loadData();
  }, [candidateId]);

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    if (!candidateId) return;
    setBusy(true);
    setError(null);
    try {
      const res = await post<SavedRoadmap>(`/api/roadmap/${candidateId}/generate`, {
        skills: selectedSkills,
      });
      loadData();
      setActiveWeek(res.week);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function toggleTask(week: number, task: string, isDone: boolean) {
    if (!candidateId || !data) return;
    const targetMap = data.roadmaps.find((r) => r.week === week);
    if (!targetMap) return;

    const newDone = isDone
      ? targetMap.done.filter((t) => t !== task)
      : [...targetMap.done, task];

    // Optimistic update
    setData({
      ...data,
      roadmaps: data.roadmaps.map((r) =>
        r.week === week ? { ...r, done: newDone } : r
      ),
    });

    try {
      await post(`/api/roadmap/${candidateId}/tasks`, {
        week,
        done: newDone,
      });
    } catch (err) {
      setError((err as Error).message);
      loadData();
    }
  }

  if (candidateLoading) return <Loading label="Loading candidate..." />;
  if (!candidate) return <NeedsCandidate />;

  const currentRoadmap = data?.roadmaps.find((r) => r.week === activeWeek);
  const allAvailableSkills = Array.from(
    new Set([...(data?.gaps || []), ...(data?.role_skills || [])])
  );

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Adaptive Study Routine"
        title="7-Day Skill Roadmap"
        lead="A structured, day-by-day learning schedule targeting your diagnosed skill gaps. Work through lessons, free resources, and verified tasks to prove readiness."
      />

      <div className="panel p-6">
        <h2 className="text-base font-semibold text-ink">Generate a new 7-day roadmap</h2>
        <p className="mt-1 text-xs text-muted">
          Suggested from {data?.gaps_source || "your target role skills"} for{" "}
          <strong className="text-ink">{candidate.target_role}</strong>. Select up to 7 skills.
        </p>

        <form onSubmit={handleGenerate} className="mt-4 space-y-4">
          <div className="flex flex-wrap gap-2">
            {allAvailableSkills.map((s) => {
              const active = selectedSkills.includes(s);
              return (
                <button
                  type="button"
                  key={s}
                  onClick={() => {
                    setSelectedSkills((prev) =>
                      active ? prev.filter((x) => x !== s) : [...prev, s]
                    );
                  }}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                    active
                      ? "bg-ink text-bg"
                      : "border border-hair text-muted hover:border-ink hover:text-ink"
                  }`}
                >
                  {s}
                </button>
              );
            })}
          </div>

          {error && <ErrorNote message={error} />}

          <button
            type="submit"
            disabled={busy || selectedSkills.length === 0}
            className="btn-ink flex items-center gap-2"
          >
            {busy ? (
              <Loader2 size={16} className="animate-spin" aria-hidden />
            ) : (
              <Sparkles size={16} aria-hidden />
            )}
            {data?.roadmaps && data.roadmaps.length > 0
              ? `Generate Week ${data.next_week}`
              : "Generate 7-Day Roadmap"}
          </button>
        </form>
      </div>

      {data && data.roadmaps.length > 0 && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hair pb-2">
            <div className="flex items-center gap-2 overflow-x-auto">
              {data.roadmaps.map((r) => (
                <button
                  key={r.week}
                  onClick={() => setActiveWeek(r.week)}
                  className={`rounded-xl px-4 py-2 text-sm font-medium transition-colors ${
                    activeWeek === r.week
                      ? "bg-ink text-bg"
                      : "text-muted hover:bg-surface hover:text-ink"
                  }`}
                >
                  Week {r.week}
                </button>
              ))}
            </div>

            {candidateId && (
              <div className="flex items-center gap-2">
                <a
                  href={`/api/plan/${candidateId}/calendar.ics`}
                  className="btn-ghost flex items-center gap-1.5 text-xs"
                  download={`study-schedule-week-${activeWeek}.ics`}
                >
                  <CalendarDays size={14} /> Download Schedule (.ics)
                </a>
                <a
                  href={`https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(`[Skill Scout Nexus] Week ${activeWeek} 7-Day Roadmap`)}&details=${encodeURIComponent(`7-day adaptive roadmap for ${candidate?.target_role || "Career Readiness"}`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-ghost flex items-center gap-1.5 text-xs text-primary-ink"
                >
                  Add to Google Calendar &rarr;
                </a>
              </div>
            )}
          </div>

          {currentRoadmap ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {(currentRoadmap.plan.days || []).map((day) => {
                const daySkill = day.focus_skill || day.focus || `Day ${day.day}`;
                const rawTasks = (day.micro_tasks && day.micro_tasks.length > 0)
                  ? day.micro_tasks
                  : (day.tasks && day.tasks.length > 0)
                    ? day.tasks
                    : [daySkill];
                const res = day.resources && day.resources[0];
                const resourceTitle = res?.title || day.free_resource || "Learning Resource";
                const resourceUrl = res?.url || day.free_resource_url;

                const allDayDone = rawTasks.every((_, idx) => currentRoadmap.done.includes(`d${day.day}:${idx}`));

                return (
                  <motion.div
                    key={day.day}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={SPRING_UI}
                    className="panel flex flex-col justify-between p-5"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="eyebrow">Day {day.day}</span>
                        {allDayDone && (
                          <Badge state="ok">
                            Completed
                          </Badge>
                        )}
                      </div>
                      <h3 className="mt-2 font-display text-base font-semibold text-ink">
                        {daySkill}
                      </h3>

                      <div className="mt-4 space-y-2.5">
                        <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                          Daily Tasks
                        </p>
                        {rawTasks.map((taskText, idx) => {
                          const taskKey = `d${day.day}:${idx}`;
                          const isDone = currentRoadmap.done.includes(taskKey);
                          return (
                            <button
                              key={taskKey}
                              type="button"
                              onClick={() => toggleTask(currentRoadmap.week, taskKey, isDone)}
                              className="flex items-start gap-2.5 text-left text-sm text-ink group w-full"
                            >
                              {isDone ? (
                                <CheckCircle2 size={16} className="text-ok shrink-0 mt-0.5" />
                              ) : (
                                <Circle size={16} className="text-muted shrink-0 mt-0.5 group-hover:text-ink" />
                              )}
                              <span className={isDone ? "line-through text-muted" : ""}>{taskText}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {resourceUrl && (
                      <div className="mt-6 border-t border-hair pt-3">
                        <a
                          href={resourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1.5 text-xs text-muted hover:text-ink"
                        >
                          <ExternalLink size={13} aria-hidden />
                          <span className="truncate">{resourceTitle}</span>
                        </a>
                      </div>
                    )}
                  </motion.div>
                );
              })}
            </div>
          ) : (
            <Empty>No roadmap for this week. Select a different week or generate a new plan.</Empty>
          )}
        </div>
      )}
    </div>
  );
}
