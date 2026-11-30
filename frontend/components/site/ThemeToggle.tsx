"use client";

import { useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";

type Theme = "light" | "system" | "dark";

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const [theme, setTheme] = useState<Theme>("system");

  useEffect(() => {
    try {
      const saved = localStorage.getItem("ssn_theme") as Theme | null;
      if (saved === "light" || saved === "dark" || saved === "system") {
        setTheme(saved);
        applyTheme(saved);
      }
    } catch {
      // ignore
    }
  }, []);

  const applyTheme = (t: Theme) => {
    if (t === "system") {
      document.documentElement.removeAttribute("data-theme");
    } else {
      document.documentElement.setAttribute("data-theme", t);
    }
  };

  const select = (t: Theme) => {
    setTheme(t);
    applyTheme(t);
    try {
      localStorage.setItem("ssn_theme", t);
    } catch {
      // ignore
    }
  };

  return (
    <div
      className="inline-flex items-center rounded-full border border-hair bg-surface/50 p-0.5 text-xs"
      role="group"
      aria-label="Color theme"
    >
      <button
        type="button"
        onClick={() => select("light")}
        title="Light mode"
        aria-pressed={theme === "light"}
        className={`flex items-center gap-1 rounded-full px-2 py-1 transition-colors ${
          theme === "light" ? "bg-ink text-bg font-medium" : "text-muted hover:text-ink"
        }`}
      >
        <Sun size={12} />
        {!compact && <span>Light</span>}
      </button>
      <button
        type="button"
        onClick={() => select("system")}
        title="System mode"
        aria-pressed={theme === "system"}
        className={`flex items-center gap-1 rounded-full px-2 py-1 transition-colors ${
          theme === "system" ? "bg-ink text-bg font-medium" : "text-muted hover:text-ink"
        }`}
      >
        <Monitor size={12} />
        {!compact && <span>System</span>}
      </button>
      <button
        type="button"
        onClick={() => select("dark")}
        title="Dark mode"
        aria-pressed={theme === "dark"}
        className={`flex items-center gap-1 rounded-full px-2 py-1 transition-colors ${
          theme === "dark" ? "bg-ink text-bg font-medium" : "text-muted hover:text-ink"
        }`}
      >
        <Moon size={12} />
        {!compact && <span>Dark</span>}
      </button>
    </div>
  );
}
