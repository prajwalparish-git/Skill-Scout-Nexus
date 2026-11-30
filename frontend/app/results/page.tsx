"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  HelpCircle,
  ListChecks,
  MessagesSquare,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  XCircle,
} from "lucide-react";
import { get } from "@/lib/api";
import { useCandidate } from "@/lib/candidate";
import { Badge, Empty, ErrorNote, Loading, NeedsCandidate, PageHeader, Ring, Stat } from "@/components/ui";
import { SPRING_UI } from "@/lib/site";

interface QuizSession {
  id?: number;
  session_id?: string | number;
  topics?: string[];
  topic?: string;
  difficulties?: string[];
  difficulty?: string;
  score?: number;
  correct?: number;
  total: number;
  score_pct?: number;
  percentage?: number;
  attempted_at?: string;
  created_at?: string;
  proctor_flags?: string[];
  critique_notes?: string;
  parts?: Array<{
    id?: number;
    topic?: string;
    difficulty?: string;
    questions?: Array<{
      id?: number;
      text?: string;
      prompt?: string;
      question?: string;
      chosen_index?: number | null;
      correct_index?: number;
      chosen?: number | null;
      correct?: number;
      explanation?: string;
      is_correct?: boolean;
    }>;
  }>;
  questions?: Array<{
    id?: number;
    text?: string;
    prompt?: string;
    question?: string;
    chosen_index?: number | null;
    correct_index?: number;
    chosen?: number | null;
    correct?: number;
    explanation?: string;
    is_correct?: boolean;
  }>;
}

interface InterviewTurn {
  id?: number;
  question: string;
  answer: string;
  overall?: number | string;
  score?: number;
  feedback?: string;
  scores?: Record<string, number>;
  rubric?: {
    relevance?: number;
    depth?: number;
    structure?: number;
    clarity?: number;
  };
}

interface InterviewSession {
  id?: number;
  session_id?: string | number;
  role?: string;
  mode?: string;
  interview_type?: string;
  track?: string;
  score?: number;
  max_score?: number;
  avg_overall?: number;
  avg_out_of_15?: number;
  percentage?: number;
  started_at?: string;
  ended_at?: string;
  criterion_avgs?: Record<string, number>;
  proctor_flags?: string[];
  feedback?: string;
  turns: InterviewTurn[];
}

interface ResultsData {
  overview: {
    readiness_score: number;
    resume_score: number;
    quiz_score: number;
    interview_score: number;
  };
  quiz_sessions: QuizSession[];
  interview_sessions: InterviewSession[];
  topic_breakdown: Array<{
    topic: string;
    correct: number;
    total: number;
    percentage: number;
  }>;
}

export default function ResultsPage() {
  const { candidate, loading: candidateLoading } = useCandidate();
  const [data, setData] = useState<ResultsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expandedQuizId, setExpandedQuizId] = useState<number | null>(null);
  const [expandedInterviewId, setExpandedInterviewId] = useState<number | null>(null);

  const candidateId = candidate?.id;

  useEffect(() => {
    if (!candidateId) return;
    get<ResultsData>(`/api/results/${candidateId}`)
      .then(setData)
      .catch((e: Error) => setError(e.message));
  }, [candidateId]);

  if (candidateLoading) return <Loading label="Loading candidate..." />;
  if (!candidate) return <NeedsCandidate />;

  const readiness = candidate.readiness_score;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Evaluation & Integrity"
        title="Assessment Scorecard & Results"
        lead="Review your complete topic mastery accuracy, question-by-question quiz reviews, mock interview transcripts, and proctoring integrity records."
      />

      {error && <ErrorNote message={error} />}

      {/* Scorecard Overview */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Quizzes Taken" value={`${data?.quiz_sessions?.length ?? 0}`} />
        <Stat
          label="Interview Sessions"
          value={`${data?.interview_sessions?.length ?? 0}`}
        />
        <Stat
          label="Topic Mastery"
          value={data?.topic_breakdown?.length ? `${data.topic_breakdown.filter((t) => t.percentage >= 60).length} strong` : "In progress"}
        />
        <Stat
          label="Target Role"
          value={candidate.target_role}
        />
      </div>

      {/* Topic Accuracy Breakdown */}
      {data?.topic_breakdown && data.topic_breakdown.length > 0 && (
        <div className="panel p-6">
          <h2 className="text-base font-semibold text-ink">Topic Accuracy & Mastery Breakdown</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.topic_breakdown.map((t) => (
              <div key={t.topic} className="rounded-xl border border-hair p-4">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-ink truncate">{t.topic}</span>
                  <span className="font-mono text-xs font-semibold tabular-nums">
                    {Math.round(t.percentage)}%
                  </span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-hair">
                  <div
                    className="h-full rounded-full bg-ink"
                    style={{ width: `${Math.min(100, Math.max(0, t.percentage))}%` }}
                  />
                </div>
                <p className="mt-2 text-xs text-muted">
                  {t.correct} of {t.total} questions correct
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Quizzes & Proctored Tests */}
      <div className="panel p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-hair pb-4">
          <div className="flex items-center gap-2">
            <ListChecks size={20} className="text-primary" />
            <h2 className="text-base font-semibold text-ink">Quiz Sessions & Proctored Tests</h2>
          </div>
          <Link href="/quiz" className="btn-hair text-xs">
            Take a new quiz
          </Link>
        </div>

        {data?.quiz_sessions && data.quiz_sessions.length > 0 ? (
          <div className="space-y-3">
            {data.quiz_sessions.map((q, qIdx) => {
              const qKey = q.session_id ?? q.id ?? qIdx;
              const isExpanded = expandedQuizId === qKey;
              const hasBreach = q.proctor_flags && q.proctor_flags.length > 0;
              const topicName = (q.topics && q.topics[0]) || q.topic || "General Quiz";
              const diffName = (q.difficulties && q.difficulties[0]) || q.difficulty || "Medium";
              const dateStr = q.attempted_at || q.created_at || "";
              const dateLabel = dateStr ? new Date(dateStr).toLocaleDateString() : "Recent";
              const correctCount = q.correct ?? q.score ?? 0;
              const totalCount = q.total || 5;
              const pct = q.score_pct ?? Math.round((correctCount / Math.max(1, totalCount)) * 100);
              const qItems =
                q.questions ||
                (q.parts ? q.parts.flatMap((p) => p.questions || []) : []);

              return (
                <div key={qKey} className="rounded-xl border border-hair overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setExpandedQuizId(isExpanded ? null : (qKey as number))}
                    className="flex w-full items-center justify-between p-4 text-left transition-colors hover:bg-surface/50"
                  >
                    <div className="flex items-center gap-3">
                      {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                      <div>
                        <p className="text-sm font-semibold text-ink">{topicName}</p>
                        <p className="text-xs text-muted">
                          Difficulty: {diffName} · {dateLabel}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      {hasBreach ? (
                        <span className="inline-flex items-center gap-1 text-xs text-warn">
                          <ShieldAlert size={14} /> Integrity Flagged
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs text-ok">
                          <ShieldCheck size={14} /> Verified
                        </span>
                      )}
                      <span className="font-mono text-sm font-semibold tabular-nums text-ink">
                        {correctCount}/{totalCount} ({Math.round(pct)}%)
                      </span>
                    </div>
                  </button>

                  {isExpanded && qItems && qItems.length > 0 && (
                    <div className="border-t border-hair bg-surface/30 p-4 space-y-3">
                      {qItems.map((item, idx) => {
                        const itemPrompt = item.text || item.prompt || item.question || `Question ${idx + 1}`;
                        const isCorrect =
                          typeof item.is_correct === "boolean"
                            ? item.is_correct
                            : item.chosen_index !== null &&
                              item.chosen_index !== undefined &&
                              item.chosen_index === item.correct_index;
                        const isBlank = item.chosen_index === null || item.chosen_index === undefined;

                        return (
                          <div key={idx} className="rounded-lg border border-hair/60 bg-bg p-3 text-xs space-y-1.5">
                            <p className="font-medium text-ink">
                              {idx + 1}. {itemPrompt}
                            </p>
                            <div className="flex items-center gap-2">
                              {isCorrect ? (
                                <span className="flex items-center gap-1 text-ok font-medium">
                                  <CheckCircle2 size={13} /> Correct
                                </span>
                              ) : isBlank ? (
                                <span className="flex items-center gap-1 text-muted font-medium">
                                  <HelpCircle size={13} /> Unanswered
                                </span>
                              ) : (
                                <span className="flex items-center gap-1 text-warn font-medium">
                                  <XCircle size={13} /> Incorrect
                                </span>
                              )}
                            </div>
                            {item.explanation && (
                              <p className="text-muted pt-1 border-t border-hair/40">{item.explanation}</p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <Empty>No quizzes completed yet. Take your first quiz to record topic results.</Empty>
        )}
      </div>

      {/* Mock Interview Reviews */}
      <div className="panel p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-hair pb-4">
          <div className="flex items-center gap-2">
            <MessagesSquare size={20} className="text-primary" />
            <h2 className="text-base font-semibold text-ink">Mock Interview Evaluations</h2>
          </div>
          <Link href="/interview" className="btn-hair text-xs">
            Start mock interview
          </Link>
        </div>

        {data?.interview_sessions && data.interview_sessions.length > 0 ? (
          <div className="space-y-3">
            {data.interview_sessions.map((iv, ivIdx) => {
              const ivKey = iv.session_id ?? iv.id ?? ivIdx;
              const isExpanded = expandedInterviewId === ivKey;
              const title = iv.mode || iv.role || iv.interview_type || "Mock Interview";
              const dateStr = iv.ended_at || iv.started_at || "";
              const dateLabel = dateStr ? new Date(dateStr).toLocaleDateString() : "Recent";
              const rubricScore = iv.avg_overall ?? iv.score ?? 0;
              const rubricMax = iv.max_score || 5;

              return (
                <div key={ivKey} className="rounded-xl border border-hair overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setExpandedInterviewId(isExpanded ? null : (ivKey as number))}
                    className="flex w-full items-center justify-between p-4 text-left transition-colors hover:bg-surface/50"
                  >
                    <div className="flex items-center gap-3">
                      {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                      <div>
                        <p className="text-sm font-semibold text-ink">{title}</p>
                        <p className="text-xs text-muted">
                          {iv.turns.length} turns · {dateLabel}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-sm font-semibold tabular-nums text-ink">
                      Rubric: {typeof rubricScore === "number" ? rubricScore.toFixed(1) : rubricScore}/{rubricMax}
                    </span>
                  </button>

                  {isExpanded && (
                    <div className="border-t border-hair bg-surface/30 p-4 space-y-4">
                      {iv.feedback && (
                        <div className="rounded-lg border border-hair/60 bg-bg p-3 text-xs text-muted">
                          <p className="font-semibold text-ink mb-1">Overall Feedback:</p>
                          {iv.feedback}
                        </div>
                      )}

                      {iv.turns.map((turn, idx) => (
                        <div key={turn.id || idx} className="rounded-lg border border-hair/60 bg-bg p-3 text-xs space-y-2">
                          <p className="font-medium text-ink">Q: {turn.question}</p>
                          <p className="text-muted bg-surface/50 p-2 rounded">
                            <strong>Your Answer:</strong> {turn.answer}
                          </p>
                          {(turn.scores || turn.rubric) && (
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 font-mono text-[11px]">
                              {Object.entries(turn.scores || turn.rubric || {}).map(([k, v]) => (
                                <span key={k} className="capitalize">
                                  {k}: {v}/5
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <Empty>No interviews completed yet. Complete a mock interview to evaluate your response rubric.</Empty>
        )}
      </div>
    </div>
  );
}
