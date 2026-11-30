"use client";

// "Feedback to devs": rating, category and a message. Saved in this browser at once (the
// confirmation is instant), and one click files the same text as a GitHub issue.
import { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Bug, CheckCircle2, Lightbulb, MessageSquareQuote, Paintbrush, Send, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { FEEDBACK_KEY, useConsent } from "@/lib/consent";
import { CONSENT_TEXT, GITHUB_URL, SPRING } from "@/lib/site";
import { GitHubIcon } from "./Brand";

const KEY = FEEDBACK_KEY;
const MAX = 800;
const CATEGORIES = [
  { id: "bug", label: "Bug", icon: Bug },
  { id: "ui", label: "UI suggestion", icon: Paintbrush },
  { id: "feature", label: "Feature", icon: Lightbulb },
] as const;
const RATINGS = [
  [1, "Poor"],
  [2, "Fair"],
  [3, "Good"],
  [4, "Great"],
  [5, "Excellent"],
] as const;

type Category = (typeof CATEGORIES)[number]["id"];
type Entry = { rating: number; category: Category; message: string; page: string; at: string };

function save(entry: Entry): boolean {
  try {
    const list: Entry[] = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    localStorage.setItem(KEY, JSON.stringify([entry, ...list].slice(0, 50)));
    return true;
  } catch {
    return false;
  }
}

function issueUrl(rating: number | null, category: Category, message: string, page: string): string {
  const label = CATEGORIES.find((c) => c.id === category)!.label;
  const title = `[${label}] ${message.trim().split("\n")[0].slice(0, 70) || "Feedback"}`;
  const body = [
    message.trim() || "_Describe it here._",
    "",
    "---",
    `Category: ${label}`,
    rating ? `Rating: ${rating}/5` : null,
    `Page: ${page}`,
  ]
    .filter((l) => l !== null)
    .join("\n");
  return `${GITHUB_URL}/issues/new?${new URLSearchParams({ title, body })}`;
}

export function FeedbackForm({ onClose }: { onClose?: () => void }) {
  const [rating, setRating] = useState<number | null>(null);
  const [category, setCategory] = useState<Category>("ui");
  const [message, setMessage] = useState("");
  const [toast, setToast] = useState<{ ok: boolean; issue: string } | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [errors, setErrors] = useState<{ rating?: string; message?: string; consent?: string }>({});
  const consent = useConsent();
  const page = usePathname() ?? "/";
  const consentBox = useRef<HTMLInputElement>(null);
  const ratingBox = useRef<HTMLFieldSetElement>(null);
  const textBox = useRef<HTMLTextAreaElement>(null);

  const uid = useId();
  const ids = {
    rating: `${uid}-rating-error`,
    message: `${uid}-message-error`,
    consent: `${uid}-consent-error`,
    count: `${uid}-count`,
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => {
      setToast(null);
      if (onClose) onClose();
    }, 4500);
    return () => clearTimeout(t);
  }, [toast, onClose]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: { rating?: string; message?: string; consent?: string } = {};
    if (rating === null) nextErrors.rating = "Pick a rating from 1 to 5.";
    if (!message.trim()) nextErrors.message = "Write a sentence or two about what worked or broke.";
    if (!agreed) nextErrors.consent = "Consent to processing is required to send feedback.";
    setErrors(nextErrors);

    if (nextErrors.rating) {
      ratingBox.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      ratingBox.current?.focus();
      return;
    }
    if (nextErrors.message) {
      textBox.current?.focus();
      return;
    }
    if (nextErrors.consent) {
      consentBox.current?.focus();
      return;
    }

    const ok = consent?.feedbackNotes ? save({ rating: rating!, category, message, page, at: new Date().toISOString() }) : false;
    const issue = issueUrl(rating, category, message, page);
    setToast({ ok, issue });
    setRating(null);
    setMessage("");
    setAgreed(false);
  };

  return (
    <form
      onSubmit={submit}
      className="card relative flex flex-col justify-between border-hair bg-bg p-6 text-sm"
      aria-label="Feedback to the developers"
    >
      <div>
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-display text-lg font-semibold tracking-tight text-ink flex items-center gap-2">
            <MessageSquareQuote size={18} className="text-primary-ink" /> Feedback to the devs
          </h2>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="grid h-7 w-7 place-items-center rounded-lg border border-hair text-muted hover:text-ink hover:bg-surface"
              aria-label="Close feedback"
            >
              <X size={15} />
            </button>
          )}
        </div>

        <fieldset ref={ratingBox} className="mt-4" aria-describedby={errors.rating ? ids.rating : undefined}>
          <legend className="mb-2 text-xs text-muted">How is it so far? (required)</legend>
          <div className="flex flex-wrap gap-1.5">
            {RATINGS.map(([n, word]) => (
              <label key={n} className="cursor-pointer">
                <input
                  type="radio"
                  name="rating"
                  value={n}
                  checked={rating === n}
                  aria-invalid={errors.rating ? true : undefined}
                  onChange={() => {
                    setRating(n);
                    setErrors((x) => ({ ...x, rating: undefined }));
                  }}
                  className="peer sr-only"
                />
                <span
                  className="flex items-center gap-1.5 rounded-full border border-hair px-3 py-1 font-mono text-xs text-muted transition-colors hover:border-line hover:text-ink peer-checked:border-ink peer-checked:bg-ink peer-checked:text-bg peer-focus-visible:ring-2 peer-focus-visible:ring-primary/60"
                  title={word}
                >
                  {n}
                  <span className="sr-only"> out of 5, {word}</span>
                </span>
              </label>
            ))}
          </div>
          {errors.rating && (
            <p id={ids.rating} role="alert" className="mt-2 text-xs font-medium text-bad">
              {errors.rating}
            </p>
          )}
        </fieldset>

        <fieldset className="mt-4">
          <legend className="mb-2 text-xs text-muted">What is it about?</legend>
          <div className="grid grid-cols-3 gap-1 rounded-full border border-hair p-1">
            {CATEGORIES.map(({ id, label, icon: Icon }) => (
              <label key={id} className="relative cursor-pointer">
                <input
                  type="radio"
                  name="category"
                  value={id}
                  checked={category === id}
                  onChange={() => setCategory(id)}
                  className="peer sr-only"
                />
                {category === id && (
                  <motion.span layoutId="feedback-cat" className="absolute inset-0 rounded-full bg-ink" transition={SPRING} />
                )}
                <span
                  className={`relative flex items-center justify-center gap-1.5 rounded-full px-2 py-1.5 text-xs font-medium transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-primary/60 ${
                    category === id ? "text-bg" : "text-muted hover:text-ink"
                  }`}
                >
                  <Icon size={13} aria-hidden />
                  <span className="truncate">{label}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="mt-4">
          <div className="mb-2 flex justify-between text-xs text-muted">
            <label htmlFor={`${uid}-message`}>Message (required)</label>
            <span id={ids.count} className="font-mono tabular-nums">
              {message.length} of {MAX} characters
            </span>
          </div>
          <textarea
            id={`${uid}-message`}
            ref={textBox}
            className="input min-h-[88px] resize-y rounded-xl bg-surface/50"
            maxLength={MAX}
            value={message}
            aria-invalid={errors.message ? true : undefined}
            aria-describedby={[ids.count, errors.message ? ids.message : ""].filter(Boolean).join(" ")}
            onChange={(e) => {
              setMessage(e.target.value);
              setErrors((x) => ({ ...x, message: undefined }));
            }}
            placeholder="What worked, what broke, what you wish it did…"
          />
          {errors.message && (
            <p id={ids.message} role="alert" className="mt-2 text-xs font-medium text-bad">
              {errors.message}
            </p>
          )}
        </div>

        <div className="mt-4">
          <label className="flex cursor-pointer items-start gap-2.5 text-xs">
            <input
              ref={consentBox}
              type="checkbox"
              checked={agreed}
              aria-invalid={errors.consent ? true : undefined}
              aria-describedby={errors.consent ? ids.consent : undefined}
              onChange={(e) => {
                setAgreed(e.target.checked);
                setErrors((x) => ({ ...x, consent: undefined }));
              }}
              className="mt-0.5 h-4 w-4 shrink-0 accent-[rgb(var(--primary))]"
            />
            <span>{CONSENT_TEXT}</span>
          </label>
          <p className="mt-1 pl-[1.625rem] text-xs">
            <Link href="/privacy" className="font-medium text-primary-ink underline underline-offset-2">
              Read the Privacy Policy
            </Link>
          </p>
          {errors.consent && (
            <p id={ids.consent} role="alert" className="mt-2 text-xs font-medium text-bad">
              {errors.consent}
            </p>
          )}
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <button type="submit" className="btn-ink">
          <Send size={14} aria-hidden /> Send feedback
        </button>
        <a
          href={issueUrl(rating, category, message, page)}
          target="_blank"
          rel="noopener noreferrer"
          className="btn rounded-full px-3 text-muted hover:text-ink text-xs"
        >
          <GitHubIcon size={14} /> Open GitHub issue
        </a>
      </div>

      <div aria-live="polite" className="fixed bottom-4 right-4 z-[70] sm:bottom-6 sm:right-6">
        <AnimatePresence>
          {toast && (
            <motion.div
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={SPRING}
              className="flex max-w-xs items-start gap-2.5 rounded-2xl bg-ink px-4 py-3 text-sm text-bg shadow-2xl"
            >
              <CheckCircle2 size={18} className="mt-0.5 shrink-0" aria-hidden />
              <span>
                <span className="block font-medium">Thanks, feedback received.</span>
                <span className="block text-bg/70 text-xs">
                  {toast.ok ? "A copy is saved in this browser." : "Nothing was stored (see Manage cookies)."}{" "}
                  <a href={toast.issue} target="_blank" rel="noreferrer" className="font-medium text-bg underline underline-offset-2">
                    Send it to GitHub
                  </a>{" "}
                  to reach the devs directly.
                </span>
              </span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </form>
  );
}

/** Small trigger icon / button that opens the feedback form in a sleek modal */
export function FeedbackModal() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-full border border-hair bg-bg px-2.5 py-1 text-xs text-muted hover:border-line hover:text-ink transition-colors"
        title="Send feedback to the developers"
      >
        <MessageSquareQuote size={13} className="text-primary-ink" />
        <span>Feedback to devs</span>
      </button>

      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/40 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.15 }}
              className="w-full max-w-lg overflow-hidden rounded-2xl shadow-2xl"
            >
              <FeedbackForm onClose={() => setOpen(false)} />
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
