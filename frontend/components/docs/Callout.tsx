import { AlertTriangle, Info, Lightbulb, ShieldCheck, type LucideIcon } from "lucide-react";

export type CalloutVariant = "info" | "tip" | "warn" | "security";

const CONFIG: Record<
  CalloutVariant,
  {
    icon: LucideIcon;
    label: string;
    border: string;
    accent: string;
    bg: string;
  }
> = {
  info: {
    icon: Info,
    label: "Note",
    border: "border-info/30",
    accent: "text-info",
    bg: "bg-info/[0.04]",
  },
  tip: {
    icon: Lightbulb,
    label: "Tip",
    border: "border-ok/30",
    accent: "text-ok",
    bg: "bg-ok/[0.04]",
  },
  warn: {
    icon: AlertTriangle,
    label: "Important",
    border: "border-warn/35",
    accent: "text-warn",
    bg: "bg-warn/[0.05]",
  },
  security: {
    icon: ShieldCheck,
    label: "Security",
    border: "border-primary/35",
    accent: "text-primary-ink",
    bg: "bg-primary/[0.05]",
  },
};

export function Callout({
  variant = "info",
  title,
  children,
}: {
  variant?: CalloutVariant;
  title?: string;
  children: React.ReactNode;
}) {
  const { icon: Icon, label, border, accent, bg } = CONFIG[variant];

  return (
    <aside
      aria-label={title ?? label}
      className={`my-5 rounded-2xl border ${border} ${bg} p-4 sm:p-5`}
    >
      <div className="flex items-start gap-3">
        <Icon size={18} className={`mt-0.5 shrink-0 ${accent}`} aria-hidden />
        <div className="min-w-0 flex-1 text-sm leading-relaxed text-muted [&_code]:rounded [&_code]:bg-bg/80 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[12px] [&_code]:text-ink [&_strong]:font-medium [&_strong]:text-ink">
          <p className={`font-mono text-[11px] font-semibold uppercase tracking-[0.16em] ${accent}`}>
            {title ?? label}
          </p>
          <div className="mt-1.5 space-y-2">{children}</div>
        </div>
      </div>
    </aside>
  );
}
