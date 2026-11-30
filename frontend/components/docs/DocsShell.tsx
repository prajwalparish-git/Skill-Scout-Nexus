"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Building2,
  ChevronRight,
  Code2,
  GraduationCap,
  Menu,
  Search,
  X,
  type LucideIcon,
} from "lucide-react";
import { ThemeToggle } from "@/components/site/ThemeToggle";
import {
  DOC_GUIDES,
  getGuideByPath,
  getPrevNextGuides,
  normalizeDocPath,
  searchDocs,
  type DocAudience,
  type DocGuide,
} from "./docs-data";

const ICONS: Record<DocAudience, LucideIcon> = {
  overview: BookOpen,
  developers: Code2,
  organizations: Building2,
  students: GraduationCap,
};

function SidebarNav({
  activePath,
  activeSectionId,
  query,
  onQueryChange,
  onNavigate,
  onBack,
  searchInputId,
}: {
  activePath: string;
  activeSectionId: string;
  query: string;
  onQueryChange: (v: string) => void;
  onNavigate?: () => void;
  onBack?: () => void;
  searchInputId: string;
}) {
  const hits = useMemo(() => searchDocs(query), [query]);
  const isSearching = query.trim().length > 0;

  return (
    <div className="space-y-4">
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-hair bg-surface px-3 py-2 text-xs font-semibold text-ink shadow-sm transition-all hover:bg-hover hover:border-hair-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          <ArrowLeft size={13} className="text-muted" aria-hidden />
          <span>Back to app</span>
        </button>
      )}

      <div>
        <label htmlFor={searchInputId} className="sr-only">
          Search documentation
        </label>
        <div className="relative">
          <Search
            size={14}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
            aria-hidden
          />
          <input
            id={searchInputId}
            type="search"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Search guides & sections…"
            className="input py-2 pl-9 pr-8 text-xs"
          />
          {isSearching && (
            <button
              type="button"
              onClick={() => onQueryChange("")}
              aria-label="Clear documentation search"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <X size={13} aria-hidden />
            </button>
          )}
        </div>
      </div>

      {isSearching ? (
        <div aria-live="polite" className="space-y-2">
          <p className="eyebrow px-1">
            {hits.length} {hits.length === 1 ? "result" : "results"}
          </p>
          {hits.length === 0 ? (
            <p className="rounded-xl border border-hair bg-surface/50 p-3 text-xs text-muted">
              No matching sections. Try terms like <code>python-bridge</code>, <code>CSV</code>,{" "}
              <code>ProctorGuard</code>, or <code>ssn_session</code>.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {hits.map((hit) => (
                <li key={hit.href}>
                  <Link
                    href={hit.href}
                    onClick={() => {
                      onNavigate?.();
                    }}
                    className="block rounded-xl border border-hair bg-bg p-2.5 transition-colors hover:border-line hover:bg-surface/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                  >
                    <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-primary-ink">
                      {hit.guideTitle}
                    </p>
                    <p className="mt-0.5 text-xs font-semibold text-ink">{hit.sectionLabel}</p>
                    <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-muted">
                      {hit.summary}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <nav aria-label="Documentation navigation" className="space-y-3">
          <p className="eyebrow px-2">Guides</p>
          <ul className="space-y-1">
            {DOC_GUIDES.map((guide) => {
              const Icon = ICONS[guide.audience];
              const isActiveRoute = activePath === guide.href;
              return (
                <li key={guide.href}>
                  <Link
                    href={guide.href}
                    aria-current={isActiveRoute ? "page" : undefined}
                    onClick={() => onNavigate?.()}
                    className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                      isActiveRoute
                        ? "border border-hair bg-bg font-semibold text-ink shadow-[0_1px_2px_rgb(var(--ink)/0.06)]"
                        : "text-muted hover:bg-surface/70 hover:text-ink"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <Icon size={15} className="shrink-0" aria-hidden />
                      <span className="truncate">{guide.shortTitle}</span>
                    </span>
                    <ChevronRight
                      size={13}
                      className={`shrink-0 transition-transform ${
                        isActiveRoute ? "rotate-90 text-primary-ink" : "opacity-50"
                      }`}
                      aria-hidden
                    />
                  </Link>

                  {isActiveRoute && (
                    <ul className="mt-1.5 space-y-0.5 border-l border-hair pl-3 ml-5">
                      {guide.sections.map((sec) => {
                        const isActiveSection = activeSectionId === sec.id;
                        return (
                          <li key={sec.id}>
                            <Link
                              href={`${guide.href}#${sec.id}`}
                              onClick={() => onNavigate?.()}
                              className={`block rounded-lg px-2 py-1 text-xs leading-snug transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                                isActiveSection
                                  ? "bg-surface font-medium text-ink"
                                  : "text-muted hover:text-ink"
                              }`}
                            >
                              {sec.label}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </div>
  );
}

function GuidePager({ prev, next }: { prev: DocGuide | null; next: DocGuide | null }) {
  if (!prev && !next) return null;
  return (
    <nav
      aria-label="Guide pagination"
      className="mt-12 grid gap-3 border-t border-hair pt-8 sm:grid-cols-2"
    >
      {prev ? (
        <Link
          href={prev.href}
          className="panel group flex flex-col justify-between p-4 transition-colors hover:border-line focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          <span className="inline-flex items-center gap-1 font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
            <ArrowLeft
              size={12}
              className="transition-transform group-hover:-translate-x-0.5"
              aria-hidden
            />
            Previous guide
          </span>
          <span className="mt-1.5 font-display text-base font-semibold text-ink">
            {prev.title}
          </span>
        </Link>
      ) : (
        <div className="hidden sm:block" />
      )}

      {next && (
        <Link
          href={next.href}
          className="panel group flex flex-col items-end justify-between p-4 text-right transition-colors hover:border-line focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          <span className="inline-flex items-center gap-1 font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
            Next guide
            <ArrowRight
              size={12}
              className="transition-transform group-hover:translate-x-0.5"
              aria-hidden
            />
          </span>
          <span className="mt-1.5 font-display text-base font-semibold text-ink">
            {next.title}
          </span>
        </Link>
      )}
    </nav>
  );
}

export function DocsShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname() ?? "/docs";
  const activePath = normalizeDocPath(pathname);
  const activeGuide = useMemo(() => getGuideByPath(activePath), [activePath]);
  const { prev, next } = useMemo(() => getPrevNextGuides(activePath), [activePath]);

  const [query, setQuery] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeSectionId, setActiveSectionId] = useState(
    activeGuide.sections[0]?.id ?? "",
  );

  const mobileTriggerRef = useRef<HTMLButtonElement>(null);
  const mobileCloseRef = useRef<HTMLButtonElement>(null);

  const handleBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push("/dashboard");
    }
  };

  // Reset active section when route changes
  useEffect(() => {
    setActiveSectionId(activeGuide.sections[0]?.id ?? "");
    setDrawerOpen(false);
  }, [activeGuide]);

  // Track visible section headings with IntersectionObserver
  useEffect(() => {
    const ids = activeGuide.sections.map((s) => s.id);
    const elements = ids
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);

    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0 && visible[0].target.id) {
          setActiveSectionId(visible[0].target.id);
        }
      },
      { rootMargin: "-110px 0px -65% 0px", threshold: [0, 0.25, 0.5] },
    );

    for (const el of elements) observer.observe(el);
    return () => observer.disconnect();
  }, [activeGuide]);

  // Escape-to-close and focus management for mobile drawer
  useEffect(() => {
    if (!drawerOpen) return;
    mobileCloseRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDrawerOpen(false);
        mobileTriggerRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen]);

  return (
    <div className="relative min-h-screen overflow-x-clip surface-light">
      {/* Top Docs Header with Back Button */}
      <header className="sticky top-0 z-40 border-b border-hair bg-bg/90 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleBack}
              className="inline-flex items-center gap-1.5 rounded-lg border border-hair bg-surface px-2.5 py-1 text-xs font-semibold text-ink shadow-sm transition-colors hover:bg-hover hover:border-hair-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              aria-label="Back to previous page"
            >
              <ArrowLeft size={14} className="text-muted" aria-hidden />
              <span>Back</span>
            </button>
            <div className="h-4 w-px bg-hair hidden sm:block" aria-hidden />
            <Link href="/" className="hidden sm:flex items-center gap-2 group">
              <span className="grid h-7 w-7 place-items-center rounded-lg bg-ink text-bg font-bold font-mono text-xs">
                SSN
              </span>
              <span className="font-display text-sm font-semibold tracking-tight text-ink group-hover:text-primary-ink transition-colors">
                Skill Scout Nexus Docs
              </span>
            </Link>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 rounded-lg border border-hair px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface transition-colors"
            >
              Dashboard
            </Link>
            <ThemeToggle compact />
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 pb-20 pt-8 sm:px-6 sm:pt-10">
        {/* Mobile bar & slide-over drawer trigger */}
        <div className="mb-6 flex items-center justify-between gap-3 rounded-2xl border border-hair bg-bg/90 px-4 py-3 backdrop-blur-md lg:hidden">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={handleBack}
              className="btn-hair min-h-[2.25rem] shrink-0 px-2.5 py-1.5 text-xs inline-flex items-center gap-1.5"
              aria-label="Go back"
            >
              <ArrowLeft size={13} aria-hidden />
              <span>Back</span>
            </button>
            <div className="min-w-0">
              <p className="eyebrow truncate">{activeGuide.eyebrow}</p>
              <p className="truncate font-display text-sm font-semibold text-ink">
                {activeGuide.shortTitle}
              </p>
            </div>
          </div>
          <button
            ref={mobileTriggerRef}
            type="button"
            aria-expanded={drawerOpen}
            aria-controls="docs-mobile-drawer"
            onClick={() => setDrawerOpen((prevOpen) => !prevOpen)}
            className="btn-hair min-h-[2.25rem] shrink-0 px-3.5 py-1.5 text-xs"
          >
            <Menu size={14} aria-hidden />
            <span>Menu & search</span>
          </button>
        </div>

        {/* Mobile slide-over drawer */}
        {drawerOpen && (
          <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Documentation menu">
            <div
              className="fixed inset-0 bg-ink/40 backdrop-blur-sm"
              aria-hidden="true"
              onClick={() => {
                setDrawerOpen(false);
                mobileTriggerRef.current?.focus();
              }}
            />
            <div
              id="docs-mobile-drawer"
              className="fixed inset-y-0 left-0 z-10 w-[86vw] max-w-xs overflow-y-auto border-r border-hair bg-bg p-5 shadow-2xl"
            >
              <div className="mb-4 flex items-center justify-between border-b border-hair pb-3">
                <span className="font-display text-sm font-semibold text-ink">Documentation</span>
                <button
                  ref={mobileCloseRef}
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    mobileTriggerRef.current?.focus();
                  }}
                  aria-label="Close documentation menu"
                  className="grid h-8 w-8 place-items-center rounded-lg border border-hair text-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  <X size={15} aria-hidden />
                </button>
              </div>
              <SidebarNav
                activePath={activePath}
                activeSectionId={activeSectionId}
                query={query}
                onQueryChange={setQuery}
                onNavigate={() => setDrawerOpen(false)}
                onBack={handleBack}
                searchInputId="docs-search-mobile"
              />
            </div>
          </div>
        )}

        <div className="lg:flex lg:items-start lg:gap-10">
          {/* Desktop sticky left sidebar */}
          <aside
            aria-label="Documentation sidebar"
            className="hidden lg:block lg:w-64 lg:shrink-0 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto lg:pr-2"
          >
            <SidebarNav
              activePath={activePath}
              activeSectionId={activeSectionId}
              query={query}
              onQueryChange={setQuery}
              onBack={handleBack}
              searchInputId="docs-search-desktop"
            />
          </aside>

          {/* Main documentation article */}
          <article className="min-w-0 flex-1 max-w-3xl">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-hair pb-3">
              <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 font-mono text-xs text-muted">
                <Link href="/" className="hover:text-ink">
                  Home
                </Link>
                <span aria-hidden>/</span>
                <Link href="/docs" className="hover:text-ink">
                  Docs
                </Link>
                {activePath !== "/docs" && (
                  <>
                    <span aria-hidden>/</span>
                    <span className="text-ink">{activeGuide.shortTitle}</span>
                  </>
                )}
              </nav>

              <button
                type="button"
                onClick={handleBack}
                className="inline-flex items-center gap-1.5 rounded-lg border border-hair bg-surface px-2.5 py-1 text-xs font-medium text-ink transition-colors hover:bg-hover hover:border-hair-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <ArrowLeft size={13} aria-hidden />
                <span>Back</span>
              </button>
            </div>

            {children}

            <GuidePager prev={prev} next={next} />
          </article>

          {/* Desktop right-hand "On this page" TOC */}
          <aside
            aria-label="On this page"
            className="hidden xl:block xl:w-52 xl:shrink-0 xl:sticky xl:top-24 xl:max-h-[calc(100vh-7rem)] xl:overflow-y-auto"
          >
            <p className="eyebrow mb-3">On this page</p>
            <ul className="space-y-1 border-l border-hair pl-3">
              {activeGuide.sections.map((sec) => {
                const isActive = activeSectionId === sec.id;
                return (
                  <li key={sec.id}>
                    <a
                      href={`#${sec.id}`}
                      className={`block py-1 text-xs leading-snug transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                        isActive ? "font-medium text-primary-ink" : "text-muted hover:text-ink"
                      }`}
                    >
                      {sec.label}
                    </a>
                  </li>
                );
              })}
            </ul>
          </aside>
        </div>
      </div>
    </div>
  );
}
