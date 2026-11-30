"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { GITHUB_URL } from "@/lib/site";
import { Brand } from "./Brand";
import { openConsentSettings } from "@/lib/consent";
import { FeedbackModal } from "./Feedback";
import { ThemeToggle } from "./ThemeToggle";

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-hair bg-surface/30">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-6 px-4 py-8 sm:flex-row sm:px-6">
        <div className="flex flex-col items-center gap-1.5 sm:items-start">
          <div className="flex items-center gap-3">
            <Link href="/" className="text-ink" aria-label="Skill Scout Nexus, home">
              <Brand height={14} />
            </Link>
            <span className="text-xs text-muted">· Open source career readiness</span>
          </div>
          <p className="text-xs text-muted">
            © {new Date().getFullYear()} Skill Scout Nexus. Non-commercial college mini-project.
          </p>
        </div>

        <nav aria-label="Footer" className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-muted">
          <Link href="/docs" className="hover:text-ink transition-colors">
            Documentation
          </Link>
          <Link href="/organizations" className="hover:text-ink transition-colors">
            For Organizations
          </Link>
          <Link href="/privacy" className="hover:text-ink transition-colors">
            Privacy
          </Link>
          <Link href="/terms" className="hover:text-ink transition-colors">
            Terms
          </Link>
          <button type="button" onClick={openConsentSettings} className="hover:text-ink transition-colors">
            Cookies
          </button>
          <a
            href={GITHUB_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-ink transition-colors inline-flex items-center gap-1"
          >
            Source <ArrowUpRight size={11} aria-hidden />
          </a>
          <FeedbackModal />
          <ThemeToggle compact />
        </nav>
      </div>
    </footer>
  );
}
