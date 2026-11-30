"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, Check, Globe, Loader2, RotateCcw, Sparkles } from "lucide-react";
import { get, post, qs, type Graded, type Quiz } from "@/lib/api";
import { useCandidate } from "@/lib/candidate";
import { domainOf, useCatalog } from "@/lib/catalog";
import { Badge, ErrorNote, Kbd, PageHeader, Ring } from "@/components/ui";

const LEVELS = ["easy", "medium", "hard"] as const;
const COUNTS = [5, 10, 15, 20];
const LETTERS = ["A", "B", "C", "D", "E", "F"];

export default function QuizPage() {
  const { catalog, error: catalogError } = useCatalog();
  const { candidate } = useCandidate();
  const [selectedDomainId, setSelectedDomainId] = useState<string>("");
  const [topic, setTopic] = useState("");
  const [difficulty, setDifficulty] = useState<string>("medium");
  const [count, setCount] = useState(5);
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [answers, setAnswers] = useState<(number | null)[]>([]);
  const [current, setCurrent] = useState(0);
  const [graded, setGraded] = useState<Graded | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Initialize domain from candidate target role or default domain
  useEffect(() => {
    if (catalog && !selectedDomainId) {
      if (candidate?.target_role) {
        const d = domainOf(catalog, candidate.target_role);
        setSelectedDomainId(d.id);
      } else if (catalog.domains.length > 0) {
        setSelectedDomainId(catalog.domains[0].id);
      }
    }
  }, [catalog, candidate, selectedDomainId]);

  // Selected domain with fallback
  const domain = useMemo(() => {
    if (!catalog) return null;
    return catalog.domains.find((d) => d.id === selectedDomainId) ?? catalog.domains[0];
  }, [catalog, selectedDomainId]);

  const topics = useMemo(() => {
    return (domain?.topics ?? []).filter((t) => Object.keys(t.bank).length > 0);
  }, [domain]);

  useEffect(() => {
    if (topics.length && !topics.some((t) => t.name === topic)) {
      setTopic(topics[0].name);
    }
  }, [topics, topic]);

  const available = topics.find((t) => t.name === topic)?.bank ?? {};

  async function start(level = difficulty) {
    setBusy(true);
    setError(null);
    setGraded(null);
    try {
      const q = await get<Quiz>(
        `/api/quiz?${qs({ topic, difficulty: level, count, candidate_id: candidate?.id })}`,
      );
      setQuiz(q);
      setDifficulty(level);
      setAnswers(q.questions.map(() => null));
      setCurrent(0);
    } catch (e) {
      setError((e as Error).message);
      setQuiz(null);
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if (!quiz) return;
    setBusy(true);
    setError(null);
    try {
      setGraded(
        await post<Graded>("/api/quiz/submit", {
          candidate_id: candidate?.id ?? null,
          topic: quiz.topic,
          difficulty: quiz.difficulty,
          answers: quiz.questions.map((q, i) => ({ id: q.id, choice: answers[i] })),
        }),
      );
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const submitLatest = useRef(submit);
  submitLatest.current = () => (busy ? Promise.resolve() : submit());

  // Keyboard shortcuts while a question is on screen
  useEffect(() => {
    if (!quiz) return;
    const q = quiz.questions[current];
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null;
      if (t && ["INPUT", "TEXTAREA", "SELECT", "BUTTON", "A"].includes(t.tagName)) return;
      if (e.key === "Enter") {
        e.preventDefault();
        if (current < quiz!.questions.length - 1) setCurrent((c) => c + 1);
        else if (!graded) submitLatest.current();
        return;
      }
      if (graded || !q) return;
      let idx = -1;
      if (/^[1-9]$/.test(e.key)) idx = Number(e.key) - 1;
      else if (/^[a-zA-Z]$/.test(e.key)) idx = LETTERS.indexOf(e.key.toUpperCase());
      if (idx >= 0 && idx < q.options.length) setAnswers((a) => a.map((x, k) => (k === current ? idx : x)));
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [quiz, current, graded]);

  const blanks = answers.filter((a) => a === null).length;

  return (
    <>
      <PageHeader
        eyebrow="Question-bank quiz"
        title="Quiz"
        lead="Questions from the bank for your domain, none you have answered before. Your score updates your weak topics and next week's plan."
      />

      <ErrorNote message={catalogError} />

      <section className="card mb-8" aria-label="Quiz setup">
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-[1.2fr_1.2fr_auto_auto]">
          {/* Domain selection (Cross-target roles supported for all students) */}
          <div>
            <label className="label flex items-center gap-1.5" htmlFor="domain">
              <Globe size={13} className="text-muted" /> Domain / Career Stream
            </label>
            <select
              id="domain"
              className="input"
              value={domain?.id ?? ""}
              onChange={(e) => {
                setSelectedDomainId(e.target.value);
              }}
            >
              {catalog?.domains.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          {/* Topic selection */}
          <div>
            <label className="label" htmlFor="topic">
              Topic
            </label>
            <select id="topic" className="input" value={topic} onChange={(e) => setTopic(e.target.value)}>
              {topics.map((t) => (
                <option key={t.name} value={t.name}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          {/* Difficulty pills */}
          <fieldset>
            <legend className="label">Difficulty</legend>
            <div className="segmented">
              {LEVELS.map((l) => (
                <button
                  key={l}
                  type="button"
                  aria-pressed={difficulty === l}
                  disabled={!available[l]}
                  onClick={() => setDifficulty(l)}
                  className="segment capitalize"
                >
                  {l}
                </button>
              ))}
            </div>
          </fieldset>

          {/* Question count pills */}
          <fieldset>
            <legend className="label">Questions</legend>
            <div className="segmented">
              {COUNTS.map((n) => (
                <button key={n} type="button" aria-pressed={count === n} onClick={() => setCount(n)} className="segment font-mono">
                  {n}
                </button>
              ))}
            </div>
          </fieldset>
        </div>

        {/* Topic quick pills */}
        {topics.length > 1 && (
          <div className="mt-4 flex flex-wrap items-center gap-1.5 pt-2">
            <span className="text-xs text-muted mr-1">Quick pick:</span>
            {topics.slice(0, 8).map((t) => (
              <button
                key={t.name}
                type="button"
                onClick={() => setTopic(t.name)}
                className={`rounded-full px-2.5 py-0.5 text-xs transition-colors ${
                  topic === t.name
                    ? "bg-ink font-medium text-bg"
                    : "border border-hair text-muted hover:border-line hover:text-ink"
                }`}
              >
                {t.name}
              </button>
            ))}
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-hair pt-5">
          <button type="button" className="btn-primary" disabled={!topic || busy} aria-describedby="quiz-bank-note" onClick={() => start()}>
            {busy && !quiz ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <ArrowRight size={16} aria-hidden />}
            Start {count}-question {topic || "topic"} quiz
          </button>
          <p className="text-xs text-muted" id="quiz-bank-note">
            <span className="font-mono text-ink">{available[difficulty] ?? 0}</span> {difficulty} questions in the bank for{" "}
            {topic || "this topic"}
            {candidate ? "; you get only those you have not answered" : ""}
          </p>
        </div>
      </section>

      <ErrorNote message={error} />

      {quiz && (
        <section aria-label="Questions" className="space-y-4">
          {graded ? (
            <div className="card surface-light flex flex-wrap items-center gap-6">
              <Ring value={graded.score_pct} label="Score" suffix=" percent" size={104} />
              <div className="min-w-0 flex-1">
                <p className="eyebrow">{quiz.topic} · {quiz.difficulty}</p>
                <p className="mt-1 font-display text-2xl font-semibold tracking-tight">
                  {graded.correct} of {graded.total} correct
                </p>
                <p className="mt-1 text-sm text-muted">
                  Next suggested difficulty: <span className="font-medium capitalize text-ink">{graded.next_difficulty}</span>.
                  {candidate && " Your weak topics and next plan are updated."}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn-ghost" onClick={() => start(difficulty)}>
                  <RotateCcw size={16} aria-hidden /> Retry at the same difficulty
                </button>
                <button type="button" className="btn-primary" onClick={() => start(graded.next_difficulty)}>
                  Start next quiz ({graded.next_difficulty}) <ArrowRight size={16} aria-hidden />
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between text-xs text-muted">
              <span>
                Question <span className="font-mono font-semibold text-ink">{current + 1}</span> of {quiz.questions.length}
              </span>
              <span>
                {answers.filter((a) => a !== null).length} answered · {blanks} blank
              </span>
            </div>
          )}

          <AnimatePresence mode="wait">
            {(() => {
              const q = quiz.questions[current];
              const r = graded?.review.find((x) => x.id === q.id);
              const i = current;
              return (
                <motion.fieldset
                  key={q.id}
                  className="card"
                  aria-labelledby={`${q.id}-text`}
                  initial={{ opacity: 0, x: 16 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -16 }}
                  transition={{ duration: 0.2 }}
                >
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 shrink-0 rounded-full border border-hair px-2 py-0.5 font-mono text-[11px] text-muted">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <p id={`${q.id}-text`} className="font-medium leading-relaxed">
                      <span className="sr-only">Question {i + 1}. </span>
                      {q.text}
                    </p>
                  </div>
                  <div className="mt-4 grid gap-2 sm:grid-cols-2">
                    {q.options.map((o, j) => {
                      const picked = answers[i] === j;
                      const right = r && j === r.correct_index;
                      const wrongPick = r && picked && !r.is_correct;
                      return (
                        <motion.label
                          key={j}
                          whileTap={graded ? undefined : { scale: 0.99 }}
                          className={`flex cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-3 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-focus has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-bg ${
                            right
                              ? "border-ok bg-ok/[0.06]"
                              : wrongPick
                                ? "border-bad bg-bad/[0.05]"
                                : picked
                                  ? "border-ink bg-surface"
                                  : "border-hair"
                          } ${graded ? "cursor-default" : "hover:border-line hover:bg-surface/60"}`}
                        >
                          <input
                            type="radio"
                            name={q.id}
                            className="peer sr-only"
                            checked={picked}
                            disabled={!!graded}
                            onChange={() => setAnswers((a) => a.map((x, k) => (k === i ? j : x)))}
                          />
                          <span
                            aria-hidden
                            className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border font-mono text-[11px] ${
                              picked ? "border-ink bg-ink text-bg" : "border-line text-muted"
                            }`}
                          >
                            {LETTERS[j] ?? j + 1}
                          </span>
                          <span className="flex-1 pt-0.5">{o}</span>
                          {right && <Badge state="ok">Correct answer</Badge>}
                          {wrongPick && <Badge state="bad">Your answer</Badge>}
                          {!graded && <Kbd>{j + 1}</Kbd>}
                        </motion.label>
                      );
                    })}
                  </div>
                  {r && (
                    <p className="mt-4 flex gap-2 rounded-xl bg-surface px-4 py-3 text-sm text-muted">
                      <Sparkles size={15} className="mt-0.5 shrink-0" aria-hidden />
                      <span>
                        {r.chosen === null && <Badge state="todo">Left blank</Badge>} {r.explanation}
                      </span>
                    </p>
                  )}
                </motion.fieldset>
              );
            })()}
          </AnimatePresence>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button type="button" className="btn-ghost" disabled={current === 0} onClick={() => setCurrent((c) => c - 1)}>
              <ArrowLeft size={16} aria-hidden /> Previous
            </button>
            <div className="flex flex-wrap items-center gap-3">
              {blanks > 0 && current === quiz.questions.length - 1 && !graded && (
                <p className="text-sm text-muted">{blanks} left blank: they count as wrong.</p>
              )}
              {current < quiz.questions.length - 1 ? (
                <button type="button" className="btn-primary" onClick={() => setCurrent((c) => c + 1)}>
                  Next question <ArrowRight size={16} aria-hidden />
                  <Kbd>Enter</Kbd>
                </button>
              ) : !graded ? (
                <button type="button" className="btn-primary" disabled={busy} onClick={submit}>
                  {busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Check size={16} aria-hidden />}
                  Submit quiz answers for grading
                  <Kbd>Enter</Kbd>
                </button>
              ) : null}
            </div>
          </div>
        </section>
      )}
    </>
  );
}
