"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, Copy, Terminal } from "lucide-react";
import { SPRING } from "@/lib/site";

export interface CodeBlockProps {
  code: string;
  language?: string;
  filename?: string;
  caption?: string;
}

export function CodeBlock({ code, language, filename, caption }: CodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const trimmed = code.trimEnd();

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(trimmed);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard blocked in restricted contexts; text remains selectable */
    }
  };

  return (
    <figure className="my-5 overflow-hidden rounded-2xl border border-hair bg-surface/60">
      <div className="flex items-center justify-between gap-3 border-b border-hair bg-bg/70 px-4 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <Terminal size={13} className="shrink-0 text-muted" aria-hidden />
          {filename ? (
            <span className="truncate font-mono text-xs font-medium text-ink">{filename}</span>
          ) : (
            <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
              {language ?? "code"}
            </span>
          )}
          {filename && language && (
            <span className="chip border-hair bg-surface px-2 py-0 font-mono text-[10px] text-muted">
              {language}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={handleCopy}
          aria-label={copied ? "Copied code to clipboard" : "Copy code to clipboard"}
          className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-hair bg-bg px-2.5 font-mono text-[11px] text-muted transition-colors hover:border-line hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={copied ? "check" : "copy"}
              initial={{ scale: 0.75, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.75, opacity: 0 }}
              transition={SPRING}
              className="inline-flex items-center gap-1.5"
            >
              {copied ? (
                <>
                  <Check size={12} className="text-ok" aria-hidden />
                  <span className="text-ok">Copied</span>
                </>
              ) : (
                <>
                  <Copy size={12} aria-hidden />
                  <span>Copy</span>
                </>
              )}
            </motion.span>
          </AnimatePresence>
        </button>
      </div>

      <pre className="overflow-x-auto p-4 font-mono text-[13px] leading-relaxed text-ink">
        <code>{trimmed}</code>
      </pre>

      {caption && (
        <figcaption className="border-t border-hair bg-bg/40 px-4 py-2 text-xs text-muted">
          {caption}
        </figcaption>
      )}
    </figure>
  );
}
