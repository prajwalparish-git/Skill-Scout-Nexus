"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Briefcase,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Laptop,
  Loader2,
  LogOut,
  MonitorSmartphone,
  Server,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
} from "lucide-react";
import { get, post, type DeviceSession, type Prefs, type SettingsPayload, type Student } from "@/lib/api";
import { useCatalog } from "@/lib/catalog";
import { useCandidate } from "@/lib/candidate";
import { Badge, ErrorNote, Loading, NeedsCandidate, PageHeader } from "@/components/ui";

const when = (raw: string | number | null) => {
  if (raw === null || raw === "") return "—";
  const d = typeof raw === "number" ? new Date(raw * 1000) : new Date(raw.replace(" ", "T") + (raw.endsWith("Z") ? "" : "Z"));
  return d.toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
};

function Switch({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-4 border-t border-hair py-4 first:border-t-0 first:pt-0">
      <div className="min-w-0">
        <p className="text-sm font-medium">{label}</p>
        <p className="mt-0.5 text-xs text-muted">{hint}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full border transition-colors disabled:opacity-40 ${
          checked ? "border-ink bg-ink" : "border-hair bg-surface"
        }`}
      >
        <span
          aria-hidden
          className={`absolute top-0.5 h-[18px] w-[18px] rounded-full transition-all ${checked ? "left-[22px] bg-bg" : "left-0.5 bg-muted"}`}
        />
      </button>
    </div>
  );
}

/** Cross-domain target career role selector: lets any student target any role */
function TargetRoleSettings() {
  const { catalog } = useCatalog();
  const { candidate, setCandidate } = useCandidate();
  const [domainId, setDomainId] = useState("");
  const [role, setRole] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (catalog && candidate) {
      const currentDomain = catalog.domains.find((d) => d.roles.some((r) => r.name === candidate.target_role));
      if (currentDomain) {
        setDomainId(currentDomain.id);
      } else if (catalog.domains.length > 0) {
        setDomainId(catalog.domains[0].id);
      }
      setRole(candidate.target_role);
    }
  }, [catalog, candidate]);

  const activeDomain = catalog?.domains.find((d) => d.id === domainId) ?? catalog?.domains[0];

  const handleUpdate = async () => {
    if (!role || role === candidate?.target_role) return;
    setBusy(true);
    setError(null);
    setSuccess(false);
    try {
      const res = await post<{ student: Student }>("/api/auth/target-role", { target_role: role });
      setCandidate(res.student);
      setSuccess(true);
      setTimeout(() => setSuccess(false), 4000);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card" aria-labelledby="role-change-title">
      <h2 id="role-change-title" className="flex items-center gap-2 font-semibold">
        <Briefcase size={16} aria-hidden /> Target Career Track &amp; Domain
      </h2>
      <p className="mt-1 text-xs text-muted">
        Students can target any career path across engineering, law, civil services, commerce, management, and healthcare.
      </p>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="domain-select">
            Career Domain
          </label>
          <select
            id="domain-select"
            className="input"
            value={activeDomain?.id ?? ""}
            onChange={(e) => {
              setDomainId(e.target.value);
              const nextDom = catalog?.domains.find((d) => d.id === e.target.value);
              if (nextDom?.roles[0]) setRole(nextDom.roles[0].name);
            }}
          >
            {catalog?.domains.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="label" htmlFor="role-select">
            Target Role
          </label>
          <select id="role-select" className="input" value={role} onChange={(e) => setRole(e.target.value)}>
            {activeDomain?.roles.map((r) => (
              <option key={r.name} value={r.name}>
                {r.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && <ErrorNote message={error} />}
      {success && (
        <p className="mt-3 text-xs text-ok flex items-center gap-1.5">
          <Check size={14} /> Target role updated to <strong>{role}</strong>. Your roadmap, questions, and adaptive study plans will align with this path.
        </p>
      )}

      <div className="mt-4 flex items-center gap-3">
        <button
          type="button"
          className="btn-primary text-xs"
          disabled={busy || role === candidate?.target_role}
          onClick={handleUpdate}
        >
          {busy ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
          Update Target Role
        </button>
        {candidate?.target_role && (
          <span className="text-xs text-muted">
            Current: <strong className="text-ink">{candidate.target_role}</strong>
          </span>
        )}
      </div>
    </section>
  );
}

/** Bring Your Own AI Keys & Models: All companies provider configuration */
function AIProvidersSettings() {
  const [provider, setProvider] = useState<string>("gemini");
  const [showKey, setShowKey] = useState(false);
  const [saved, setSaved] = useState(false);

  // Stored state for all providers
  const [configs, setConfigs] = useState<{
    [key: string]: { key: string; model: string; baseUrl?: string };
  }>({
    gemini: { key: "", model: "gemini-2.5-flash" },
    openai: { key: "", model: "gpt-4o-mini" },
    anthropic: { key: "", model: "claude-3-5-haiku-20241022" },
    groq: { key: "", model: "llama-3.3-70b-versatile" },
    mistral: { key: "", model: "mistral-large-latest" },
    deepseek: { key: "", model: "deepseek-chat" },
    custom: { key: "", model: "llama3:8b", baseUrl: "http://localhost:11434/v1" },
  });

  useEffect(() => {
    try {
      const stored = localStorage.getItem("ssn_byo_ai_config");
      if (stored) {
        setConfigs(JSON.parse(stored));
      }
    } catch {
      // ignore
    }
  }, []);

  const current = configs[provider] || { key: "", model: "" };

  const updateConfig = (field: "key" | "model" | "baseUrl", val: string) => {
    setConfigs((prev) => ({
      ...prev,
      [provider]: {
        ...prev[provider],
        [field]: val,
      },
    }));
  };

  const handleSave = () => {
    try {
      localStorage.setItem("ssn_byo_ai_config", JSON.stringify(configs));
      localStorage.setItem("ssn_active_ai_provider", provider);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch {
      // ignore
    }
  };

  const PROVIDER_OPTIONS = [
    { id: "gemini", label: "Google Gemini", models: ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-1.5-pro", "gemini-1.5-flash"] },
    { id: "openai", label: "OpenAI", models: ["gpt-4o", "gpt-4o-mini", "o1-mini", "gpt-4-turbo"] },
    { id: "anthropic", label: "Anthropic Claude", models: ["claude-3-5-sonnet-20241022", "claude-3-5-haiku-20241022", "claude-3-opus-20240229"] },
    { id: "groq", label: "Groq LPU", models: ["llama-3.3-70b-versatile", "mixtral-8x7b-32768", "llama3-8b-8192"] },
    { id: "mistral", label: "Mistral AI", models: ["mistral-large-latest", "codestral-latest", "mistral-small-latest"] },
    { id: "deepseek", label: "DeepSeek", models: ["deepseek-chat", "deepseek-reasoner"] },
    { id: "custom", label: "Custom / Ollama (Self-Hosted)", models: ["llama3:8b", "mistral:7b", "qwen2.5-coder:7b", "custom"] },
  ];

  const activeMeta = PROVIDER_OPTIONS.find((p) => p.id === provider) || PROVIDER_OPTIONS[0];

  return (
    <section className="card" aria-labelledby="byo-ai-title">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 id="byo-ai-title" className="flex items-center gap-2 font-semibold">
            <Sparkles size={16} className="text-primary-ink" aria-hidden /> Personal AI Models &amp; API Keys (All Companies)
          </h2>
          <p className="mt-1 text-xs text-muted">
            Bring your own API keys and choose required models across Google, OpenAI, Anthropic, Groq, Mistral, DeepSeek, or local Ollama.
          </p>
        </div>
        <Badge state={current.key ? "ok" : "todo"}>{current.key ? "Key Configured" : "Server Default"}</Badge>
      </div>

      <div className="mt-4">
        {/* Provider Tabs */}
        <div className="flex flex-wrap gap-1.5 border-b border-hair pb-3">
          {PROVIDER_OPTIONS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setProvider(p.id);
                setShowKey(false);
              }}
              className={`rounded-full px-3 py-1 text-xs transition-colors ${
                provider === p.id
                  ? "bg-ink font-semibold text-bg"
                  : "border border-hair text-muted hover:border-line hover:text-ink"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* Selected Provider Form */}
        <div className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label">
                {activeMeta.label} API Key
              </label>
              <div className="relative">
                <input
                  type={showKey ? "text" : "password"}
                  className="input pr-10 font-mono text-xs"
                  placeholder={`Enter your ${activeMeta.label} API key`}
                  value={current.key}
                  onChange={(e) => updateConfig("key", e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => setShowKey(!showKey)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
                  title={showKey ? "Hide key" : "Show key"}
                >
                  {showKey ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            <div>
              <label className="label">Select or Type Model Name</label>
              <div className="flex gap-2">
                <select
                  className="input flex-1"
                  value={current.model}
                  onChange={(e) => updateConfig("model", e.target.value)}
                >
                  {activeMeta.models.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  className="input w-36 font-mono text-xs"
                  placeholder="Custom model"
                  value={current.model}
                  onChange={(e) => updateConfig("model", e.target.value)}
                />
              </div>
            </div>
          </div>

          {provider === "custom" && (
            <div>
              <label className="label flex items-center gap-1.5">
                <Server size={13} className="text-muted" /> Base URL (OpenAI-compatible Endpoint)
              </label>
              <input
                type="text"
                className="input font-mono text-xs"
                placeholder="http://localhost:11434/v1"
                value={current.baseUrl || ""}
                onChange={(e) => updateConfig("baseUrl", e.target.value)}
              />
            </div>
          )}

          <div className="flex items-center gap-3 pt-2">
            <button type="button" className="btn-ink text-xs" onClick={handleSave}>
              <Check size={14} /> Save AI Configuration
            </button>
            {saved && (
              <span className="text-xs text-ok flex items-center gap-1">
                <Check size={13} /> Saved successfully! Active provider set to {activeMeta.label}.
              </span>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

function Preferences() {
  const [data, setData] = useState<SettingsPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    get<SettingsPayload>("/api/auth/settings").then(setData, (e: Error) => setError(e.message));
  }, []);
  const save = async (change: Partial<Prefs>) => {
    if (!data) return;
    const before = data;
    setData({ ...data, prefs: { ...data.prefs, ...change } });
    try {
      setData(await post<SettingsPayload>("/api/auth/settings", change));
      setError(null);
    } catch (e) {
      setData(before);
      setError((e as Error).message);
    }
  };
  return (
    <section className="card" aria-labelledby="prefs-title">
      <h2 id="prefs-title" className="flex items-center gap-2 font-semibold">
        <SlidersHorizontal size={16} aria-hidden /> Preferences
      </h2>
      <div className="mt-4">
        {!data && !error && <p className="text-sm text-muted">Loading…</p>}
        {data && (
          <>
            <Switch
              label="Prepare my next steps in the background"
              hint={
                data.preload_allowed
                  ? "Writes your roadmap, next quiz and next voice question ahead of time so they open instantly. It uses AI quota, so it is off unless you turn it on."
                  : "Turned off for everyone on this server."
              }
              checked={data.prefs.preload && data.preload_allowed}
              disabled={!data.preload_allowed}
              onChange={(v) => save({ preload: v })}
            />
            <Switch
              label="Email me when my account signs in on a new device"
              hint="With the browser, operating system, IP address and approximate location, so you can spot a sign-in that was not you."
              checked={data.prefs.login_alerts}
              onChange={(v) => save({ login_alerts: v })}
            />
          </>
        )}
      </div>
      <ErrorNote message={error} />
    </section>
  );
}

function Devices() {
  const [rows, setRows] = useState<DeviceSession[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    get<DeviceSession[]>("/api/auth/sessions").then(setRows, (e: Error) => setError(e.message));
  }, []);
  useEffect(load, [load]);
  const act = async (key: string, path: string) => {
    setBusy(key);
    setError(null);
    try {
      setRows(await post<DeviceSession[]>(path, {}));
    } catch (e) {
      setError((e as Error).message);
      load();
    } finally {
      setBusy(null);
    }
  };
  const others = rows?.filter((r) => !r.current).length ?? 0;
  return (
    <section className="card" aria-labelledby="devices-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="devices-title" className="flex items-center gap-2 font-semibold">
          <MonitorSmartphone size={16} aria-hidden /> Signed-in devices
        </h2>
        {others > 0 && (
          <button type="button" className="btn-ghost text-xs" disabled={busy !== null} onClick={() => act("others", "/api/auth/sessions/revoke-others")}>
            {busy === "others" ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <LogOut size={14} aria-hidden />} Sign out all other devices
          </button>
        )}
      </div>
      <p className="mt-1 text-xs text-muted">Sign out any device you no longer use or do not recognise.</p>
      {!rows && !error && <p className="mt-4 text-sm text-muted">Loading…</p>}
      <ul className="mt-4 space-y-2">
        {rows?.map((r) => {
          const Icon = /iOS|Android/.test(r.os) ? Smartphone : Laptop;
          return (
            <li key={r.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-hair px-3 py-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-hair bg-surface" aria-hidden>
                <Icon size={16} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">
                  {r.browser} on {r.os}
                  {r.current && <span className="chip ml-2 align-middle text-[11px]">This device</span>}
                </p>
                <p className="truncate font-mono text-[11px] text-muted">
                  {[r.ip, r.location].filter(Boolean).join(" · ") || "Unknown network"} · signed in {when(r.created_at)} · active{" "}
                  {when(r.last_seen)}
                </p>
              </div>
              {!r.current && (
                <button type="button" className="btn-ghost text-xs" disabled={busy !== null} onClick={() => act(r.id, `/api/auth/sessions/${r.id}/revoke`)}>
                  {busy === r.id ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <LogOut size={14} aria-hidden />} Sign out
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <ErrorNote message={error} />
    </section>
  );
}

function Password() {
  const { setCandidate } = useCandidate();
  const [form, setForm] = useState({ current: "", password: "", confirm: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));
  return (
    <form
      className="card"
      aria-labelledby="pw-change-title"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        setDone(false);
        try {
          setCandidate((await post<{ student: Student }>("/api/auth/password", form)).student);
          setForm({ current: "", password: "", confirm: "" });
          setDone(true);
        } catch (err) {
          setError((err as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <h2 id="pw-change-title" className="flex items-center gap-2 font-semibold">
        <KeyRound size={16} aria-hidden /> Password
      </h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <label className="text-sm font-medium">
          Current password
          <input className="input mt-1 font-normal" type="password" autoComplete="current-password" required value={form.current} onChange={set("current")} />
        </label>
        <label className="text-sm font-medium">
          New password
          <input className="input mt-1 font-normal" type="password" autoComplete="new-password" required minLength={8} value={form.password} onChange={set("password")} />
        </label>
        <label className="text-sm font-medium">
          Repeat it
          <input className="input mt-1 font-normal" type="password" autoComplete="new-password" required value={form.confirm} onChange={set("confirm")} />
        </label>
      </div>
      <p className="mt-2 text-xs text-muted">8-128 characters with letters and digits.</p>
      <ErrorNote message={error} />
      {done && (
        <p role="status" className="mt-3 text-sm text-ok">
          Your password was changed.
        </p>
      )}
      <button type="submit" className="btn-ink mt-4" disabled={busy}>
        {busy && <Loader2 size={16} className="animate-spin" aria-hidden />} Change password
      </button>
    </form>
  );
}

export default function SettingsPage() {
  const { candidate, loading } = useCandidate();
  return (
    <>
      <PageHeader
        eyebrow="Settings"
        title="Account, AI Models &amp; Career Tracks"
        lead="Manage your cross-domain target role, configure personal AI provider keys and models, and review signed-in sessions."
      />
      {loading ? (
        <Loading label="Loading your settings…" />
      ) : !candidate ? (
        <NeedsCandidate />
      ) : (
        <div className="grid gap-5">
          <section className="card flex items-center justify-between gap-4" aria-label="Account">
            <div>
              <p className="text-sm font-semibold">{candidate.name}</p>
              <p className="font-mono text-xs text-muted">
                @{candidate.username} · Active Track: <span className="text-ink font-semibold">{candidate.target_role}</span>
              </p>
            </div>
            <Badge state="info">Active Profile</Badge>
          </section>

          <TargetRoleSettings />
          <AIProvidersSettings />
          <Preferences />
          <Devices />
          <Password />
        </div>
      )}
    </>
  );
}
