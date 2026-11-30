"use client";

import Link from "next/link";
import { ArrowRight, Building2, Code2, GraduationCap, Hash } from "lucide-react";
import { trackSpotlight } from "@/components/site/Brand";

export function DocHeader({
  eyebrow,
  title,
  lead,
  badges,
}: {
  eyebrow: string;
  title: string;
  lead: string;
  badges?: string[];
}) {
  return (
    <header className="pb-8">
      <p className="eyebrow">{eyebrow}</p>
      <h1 className="display mt-3 text-4xl leading-[1.03] sm:text-5xl">{title}</h1>
      <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted sm:text-lg">{lead}</p>
      {badges && badges.length > 0 && (
        <ul className="mt-5 flex flex-wrap gap-2">
          {badges.map((badge) => (
            <li
              key={badge}
              className="chip border-hair bg-surface/70 font-mono text-[11px] text-muted"
            >
              {badge}
            </li>
          ))}
        </ul>
      )}
    </header>
  );
}

export function DocSection({
  id,
  title,
  subtitle,
  children,
}: {
  id: string;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-heading`}
      className="scroll-mt-24 border-t border-hair py-9 first:border-t-0 first:pt-2"
    >
      <div className="group flex items-baseline gap-2">
        <h2
          id={`${id}-heading`}
          className="font-display text-2xl font-semibold tracking-[-0.025em] text-ink sm:text-[1.7rem]"
        >
          {title}
        </h2>
        <a
          href={`#${id}`}
          aria-label={`Direct link to ${title}`}
          className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted/60 opacity-70 transition-opacity hover:bg-surface hover:text-ink focus:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus group-hover:opacity-100"
        >
          <Hash size={15} aria-hidden />
        </a>
      </div>
      {subtitle && <p className="mt-2 text-sm leading-relaxed text-muted sm:text-[15px]">{subtitle}</p>}
      <div className="mt-5 space-y-4 text-[15px] leading-relaxed text-muted [&_code]:rounded [&_code]:border [&_code]:border-hair [&_code]:bg-surface/60 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[12.5px] [&_code]:text-ink [&_li]:ml-5 [&_li]:list-disc [&_li]:pl-1 [&_strong]:font-medium [&_strong]:text-ink">
        {children}
      </div>
    </section>
  );
}

export function DocSubSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="pt-3">
      <h3 className="font-display text-lg font-semibold tracking-tight text-ink">{title}</h3>
      <div className="mt-2.5 space-y-3">{children}</div>
    </div>
  );
}

export interface StepItem {
  title: string;
  body: React.ReactNode;
}

export function StepList({ steps }: { steps: StepItem[] }) {
  return (
    <ol className="my-5 space-y-3 [&_li]:ml-0 [&_li]:list-none [&_li]:pl-0">
      {steps.map((step, idx) => (
        <li
          key={step.title}
          className="flex gap-4 rounded-2xl border border-hair bg-bg p-4 sm:p-5"
        >
          <span
            aria-hidden
            className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-hair bg-surface font-mono text-xs font-semibold text-ink tabular-nums"
          >
            {String(idx + 1).padStart(2, "0")}
          </span>
          <div className="min-w-0 flex-1 space-y-1.5">
            <h3 className="font-display text-base font-semibold text-ink">{step.title}</h3>
            <div className="text-sm leading-relaxed text-muted">{step.body}</div>
          </div>
        </li>
      ))}
    </ol>
  );
}

export function SpecTable({
  headers,
  rows,
  caption,
}: {
  headers: string[];
  rows: React.ReactNode[][];
  caption?: string;
}) {
  return (
    <div className="my-5 overflow-hidden rounded-2xl border border-hair bg-bg">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead>
            <tr className="border-b border-hair bg-surface/65">
              {headers.map((h) => (
                <th
                  key={h}
                  scope="col"
                  className="whitespace-nowrap px-4 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-muted"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-hair">
            {rows.map((row, rIdx) => (
              <tr key={rIdx} className="align-top transition-colors hover:bg-surface/35">
                {row.map((cell, cIdx) => (
                  <td key={cIdx} className="px-4 py-3 text-[13.5px] leading-relaxed text-muted">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export type HttpMethod = "GET" | "POST" | "DELETE" | "SSE" | "ALL";

const METHOD_STYLES: Record<HttpMethod, string> = {
  GET: "border-ok/35 bg-ok/10 text-ok",
  POST: "border-info/35 bg-info/10 text-info",
  DELETE: "border-bad/35 bg-bad/10 text-bad",
  SSE: "border-primary/40 bg-primary/10 text-primary-ink",
  ALL: "border-line/50 bg-surface text-ink",
};

export function MethodBadge({ method }: { method: HttpMethod }) {
  return (
    <span
      className={`chip whitespace-nowrap font-mono text-[10.5px] font-semibold tracking-wide ${METHOD_STYLES[method]}`}
    >
      {method}
    </span>
  );
}

const AUDIENCES = [
  {
    href: "/docs/developers",
    eyebrow: "Engineering",
    title: "Developers Guide",
    badge: "Single-server Next.js + Python",
    description:
      "Local single-command setup, internal loopback FastAPI bridge, env keys, directory structure, REST/SSE contracts, cookies, AI cascades, and CI checks.",
    icon: Code2,
  },
  {
    href: "/docs/organizations",
    eyebrow: "Institutions & L&D",
    title: "Organizations Guide",
    badge: "Cohort & Drive Portal",
    description:
      "Production persistence, Org Admin registration, bulk CSV provisioning, Momentum Radar analytics, 360° student directory actions, and Placement Shortlist PDFs.",
    icon: Building2,
  },
  {
    href: "/docs/students",
    eyebrow: "Individual Learners",
    title: "Students Guide",
    badge: "End-to-End Walkthrough",
    description:
      "Account onboarding, 9-digit verification, Resume Scanner, ATS Resume Hub, Project Space, Study Plan & Roadmap, Proctored Quiz, Voice Interview, and Results.",
    icon: GraduationCap,
  },
] as const;

export function AudienceCards() {
  return (
    <div className="my-5 grid gap-4 sm:grid-cols-3">
      {AUDIENCES.map(({ href, eyebrow, title, badge, description, icon: Icon }) => (
        <Link
          key={href}
          href={href}
          onMouseMove={trackSpotlight}
          className="panel spotlight group flex flex-col justify-between p-5 transition-[border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-line focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="grid h-9 w-9 place-items-center rounded-xl border border-hair bg-surface text-ink">
                <Icon size={17} aria-hidden />
              </span>
              <span className="chip border-hair bg-surface/70 font-mono text-[10px] text-muted">
                {badge}
              </span>
            </div>
            <p className="eyebrow mt-4">{eyebrow}</p>
            <h3 className="mt-1 font-display text-lg font-semibold tracking-tight text-ink">
              {title}
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-muted">{description}</p>
          </div>
          <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-primary-ink">
            Read guide
            <ArrowRight
              size={13}
              className="transition-transform duration-200 group-hover:translate-x-0.5"
              aria-hidden
            />
          </span>
        </Link>
      ))}
    </div>
  );
}
