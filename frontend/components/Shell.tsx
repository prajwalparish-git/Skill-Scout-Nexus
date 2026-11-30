"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import {
  Award,
  CalendarDays,
  Clock,
  Cpu,
  FileText,
  Gauge,
  ListChecks,
  LogIn,
  LogOut,
  MessagesSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Sparkles,
  Target,
  type LucideIcon,
} from "lucide-react";
import { useCandidate } from "@/lib/candidate";
import { SPRING_UI } from "@/lib/site";
import { useAuth } from "./site/auth";
import { Brand } from "./site/Brand";
import { PasswordNotice } from "./PasswordNotice";
import { SiteFooter } from "./site/Footer";
import { SiteNav } from "./site/Nav";
import { SmoothScroll } from "./site/SmoothScroll";
import { ThemeToggle } from "./site/ThemeToggle";

const NAV: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/dashboard", label: "Dashboard", icon: Gauge },
  { href: "/resume-builder", label: "Resume builder", icon: FileText },
  { href: "/scanner", label: "Resume scanner", icon: Target },
  { href: "/quiz", label: "Quiz", icon: ListChecks },
  { href: "/interview", label: "Mock interview", icon: MessagesSquare },
  { href: "/plan", label: "Study plan", icon: CalendarDays },
  { href: "/roadmap", label: "7-day roadmap", icon: Clock },
  { href: "/projects", label: "Project space", icon: Sparkles },
  { href: "/results", label: "Results & review", icon: Award },
  { href: "/settings", label: "Settings", icon: Settings },
];

/** Public pages: the floating top bar, full-bleed content and the footer, no app sidebar. */
const PUBLIC = new Set(["/", "/organizations", "/privacy", "/terms", "/cookies", "/login"]);

const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");

/** The signed-in student: avatar, details and sign out (readiness score removed). */
function ProfileCard({ collapsed }: { collapsed?: boolean }) {
  const { candidate, signOut, error, loading } = useCandidate();
  const { open } = useAuth();

  if (loading)
    return (
      <div className={`rounded-2xl border border-hair bg-bg p-3 shadow-[0_1px_2px_rgb(var(--ink)/0.04)] ${collapsed ? "flex justify-center" : ""}`} aria-hidden>
        <span className="h-10 w-10 shrink-0 animate-pulse rounded-full bg-hair" />
      </div>
    );

  if (collapsed) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-2xl border border-hair bg-bg p-2 shadow-[0_1px_2px_rgb(var(--ink)/0.04)]">
        {candidate ? (
          <>
            <span
              title={`${candidate.name} (@${candidate.username})`}
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ink font-mono text-xs font-semibold text-bg"
            >
              {initials(candidate.name)}
            </span>
            <button
              type="button"
              title="Sign out"
              className="btn-ghost h-8 w-8 p-0"
              onClick={signOut}
            >
              <LogOut size={14} aria-hidden />
            </button>
          </>
        ) : (
          <button
            type="button"
            title="Sign in"
            className="btn-ink h-8 w-8 p-0"
            onClick={() => open("signin")}
          >
            <LogIn size={14} aria-hidden />
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-hair bg-bg p-3 shadow-[0_1px_2px_rgb(var(--ink)/0.04)]">
      {candidate ? (
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ink font-mono text-xs font-semibold text-bg" aria-hidden>
            {initials(candidate.name)}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{candidate.name}</p>
            <p className="truncate font-mono text-[11px] text-muted">@{candidate.username}</p>
          </div>
        </div>
      ) : (
        <p className="text-sm font-medium">Guest</p>
      )}
      {candidate ? (
        <button type="button" className="btn-ghost mt-3 min-h-[2.25rem] w-full py-1.5 text-xs" onClick={signOut}>
          <LogOut size={14} aria-hidden /> Sign out
        </button>
      ) : (
        <button type="button" className="btn-ink mt-3 min-h-[2.25rem] w-full py-1.5 text-xs" onClick={() => open("signin")}>
          <LogIn size={14} aria-hidden /> Sign in
        </button>
      )}
      {error && (
        <p role="alert" className="mt-2 text-xs text-bad">
          {error}
        </p>
      )}
    </div>
  );
}

/** Compact status bar: which tool and candidate's track (readiness score removed). */
function StatusBar({ path }: { path: string }) {
  const { candidate, loading } = useCandidate();
  const page = NAV.find((n) => path.startsWith(n.href));
  if (loading || !candidate || !page) return null;
  return (
    <div className="mb-5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
      <Link href="/dashboard" className="hover:text-ink">
        Skill Scout Nexus
      </Link>
      <span aria-hidden>/</span>
      <span className="font-medium text-ink">{page.label}</span>
      <span className="mx-1 h-3 w-px bg-hair" aria-hidden />
      <span className="flex items-center gap-1 font-medium text-ink">
        <Target size={12} aria-hidden /> {candidate.target_role}
      </span>
    </div>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [collapsed, setCollapsed] = useState(false);

  if (path.startsWith("/ops") || path.startsWith("/docs")) return <>{children}</>;

  if (PUBLIC.has(path))
    return (
      <>
        <SmoothScroll />
        <SiteNav />
        <main id="main-content" tabIndex={-1} className="focus:outline-none">
          {children}
        </main>
        <SiteFooter />
      </>
    );

  return (
    <div className="min-h-screen lg:flex">
      <header
        className={`sticky top-0 z-40 border-b border-hair bg-bg/85 backdrop-blur-xl lg:h-screen lg:shrink-0 lg:border-b-0 lg:border-r lg:bg-surface/50 transition-all duration-200 ${
          collapsed ? "lg:w-20" : "lg:w-64"
        }`}
      >
        <div className="flex flex-col gap-3 px-3 py-3 lg:h-full lg:gap-0 lg:py-6">
          {collapsed ? (
            <div className="flex flex-col items-center gap-3 w-full">
              <Link
                href="/"
                className="rounded-lg text-ink flex justify-center"
                aria-label="Skill Scout Nexus, home"
                title="Skill Scout Nexus"
              >
                <img src="/brand/mark.svg" alt="" width={24} height={24} className="shrink-0" />
              </Link>
              <button
                type="button"
                onClick={() => setCollapsed(false)}
                className="hidden lg:grid h-8 w-8 place-items-center rounded-lg border border-hair text-muted hover:bg-bg hover:text-ink transition-colors"
                title="Expand sidebar"
                aria-label="Expand sidebar"
              >
                <PanelLeftOpen size={16} />
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 w-full">
              <Link
                href="/"
                className="rounded-lg text-ink"
                aria-label="Skill Scout Nexus, home"
                title="Skill Scout Nexus"
              >
                <Brand height={12} />
              </Link>
              <button
                type="button"
                onClick={() => setCollapsed(true)}
                className="hidden lg:grid h-8 w-8 place-items-center rounded-lg border border-hair text-muted hover:bg-bg hover:text-ink transition-colors"
                title="Collapse sidebar"
                aria-label="Collapse sidebar"
              >
                <PanelLeftClose size={16} />
              </button>
            </div>
          )}

          <nav aria-label="Pages" className="-mx-1 mt-3 overflow-x-auto lg:mx-0 lg:mt-8 lg:overflow-visible">
            {!collapsed && <p className="eyebrow mb-2 hidden px-3 lg:block">Tools</p>}
            <ul className="flex gap-1 px-1 lg:flex-col lg:px-0">
              {NAV.map(({ href, label, icon: Icon }) => {
                const active = path.startsWith(href);
                return (
                  <li key={href}>
                    <Link
                      href={href}
                      aria-current={active ? "page" : undefined}
                      title={collapsed ? label : undefined}
                      className={`relative flex items-center ${
                        collapsed ? "justify-center px-0 py-2.5" : "gap-2.5 px-3 py-2"
                      } whitespace-nowrap rounded-xl text-sm transition-colors ${
                        active ? "font-semibold text-ink" : "text-muted hover:bg-bg/70 hover:text-ink"
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="active-nav-pill"
                          transition={SPRING_UI}
                          className="absolute inset-0 rounded-xl border border-hair bg-bg shadow-[0_1px_2px_rgb(var(--ink)/0.06)]"
                        />
                      )}
                      <Icon size={16} className="relative shrink-0" aria-hidden />
                      {!collapsed && <span className="relative">{label}</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="hidden lg:mt-auto lg:block">
            <ProfileCard collapsed={collapsed} />
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="relative min-w-0 flex-1 focus:outline-none flex flex-col justify-between">
        <div>
          <div aria-hidden className="surface-light pointer-events-none absolute inset-x-0 top-0 h-72" />
          <div className="relative mx-auto w-full max-w-6xl px-4 py-8 sm:px-8 sm:py-12">
            <div className="mb-6 lg:hidden">
              <ProfileCard />
            </div>
            <PasswordNotice />
            <StatusBar path={path} />
            <motion.div
              key={path}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.15 }}
            >
              {children}
            </motion.div>
          </div>
        </div>

        <footer className="mt-auto border-t border-hair/60 py-4 px-6 text-xs text-muted flex flex-wrap items-center justify-between gap-3">
          <p>© {new Date().getFullYear()} Skill Scout Nexus. Free &amp; open source.</p>
          <div className="flex items-center gap-4">
            <Link href="/docs" className="hover:text-ink">Documentation</Link>
            <Link href="/privacy" className="hover:text-ink">Privacy</Link>
            <Link href="/terms" className="hover:text-ink">Terms</Link>
            <ThemeToggle />
          </div>
        </footer>
      </main>
    </div>
  );
}
