import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { ApiError } from "../lib/api";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

export function Card({ title, subtitle, actions, children, className, padded = true }: {
  title?: ReactNode; subtitle?: ReactNode; actions?: ReactNode; children: ReactNode;
  className?: string; padded?: boolean;
}) {
  return (
    <section className={cx(
      "rounded-xl border border-slate-200 bg-white shadow-sm shadow-slate-900/[0.03] transition-shadow duration-300 hover:shadow-md hover:shadow-slate-900/[0.04]",
      "dark:border-slate-800 dark:bg-slate-900", className)}>
      {(title || actions) && (
        <header className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
          <div>
            <h3 className="text-[15px] font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
            {subtitle && <p className="mt-0.5 text-[13px] text-slate-500 dark:text-slate-400">{subtitle}</p>}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={padded ? "p-5" : ""}>{children}</div>
    </section>
  );
}

export function PageHeader({ eyebrow, title, description, chips }: {
  eyebrow: string; title: string; description: ReactNode; chips?: string[];
}) {
  return (
    <div className="mb-5 border-b border-slate-200 pb-4 dark:border-slate-800">
      <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-600 dark:text-brand-400">{eyebrow}</div>
      <div className="mt-1 flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h1 className="text-[26px] font-bold leading-tight tracking-tight text-slate-900 dark:text-white">{title}</h1>
        {chips && (
          <div className="flex flex-wrap gap-1.5">
            {chips.map((c) => (
              <span key={c} className="rounded-full border border-brand-200 bg-brand-50 px-2.5 py-0.5 text-[11.5px] font-semibold text-brand-700 dark:border-brand-800 dark:bg-brand-900/40 dark:text-brand-300">{c}</span>
            ))}
          </div>
        )}
      </div>
      <p className="mt-1.5 max-w-4xl text-[14px] leading-relaxed text-slate-500 dark:text-slate-400">{description}</p>
    </div>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: {
  tabs: { id: T; label: string; icon?: ReactNode }[]; value: T; onChange: (t: T) => void;
}) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [bar, setBar] = useState({ left: 0, width: 0 });
  const labels = tabs.map((t) => t.label).join("|");
  useLayoutEffect(() => {
    const el = refs.current[value];
    if (el) setBar({ left: el.offsetLeft, width: el.offsetWidth });
  }, [value, labels]);
  return (
    <div className="relative mb-5 flex gap-1 overflow-x-auto border-b border-slate-200 dark:border-slate-800">
      {tabs.map((t) => (
        <button key={t.id} ref={(el) => { refs.current[t.id] = el; }} onClick={() => onChange(t.id)}
          className={cx("flex items-center gap-1.5 whitespace-nowrap px-3.5 py-2.5 text-sm font-medium transition-colors duration-200",
            value === t.id ? "text-brand-700 dark:text-brand-300"
              : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200")}>
          {t.icon}{t.label}
        </button>
      ))}
      <span className="absolute bottom-0 h-[2px] rounded-full bg-brand-600 transition-all duration-300 ease-out dark:bg-brand-400"
        style={{ left: bar.left, width: bar.width }} />
    </div>
  );
}

/** Wraps the content of a tab so that switching tabs fades the new content in. */
export function Panel({ id, children }: { id: string; children: ReactNode }) {
  return <div key={id} className="animate-fade-in">{children}</div>;
}

export function Segmented<T extends string>({ options, value, onChange, label, fill = false }: {
  options: { id: T; label: string }[]; value: T; onChange: (t: T) => void; label?: string;
  /** stretch over the full width, every option the same width (for the input pane) */
  fill?: boolean;
}) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [pill, setPill] = useState({ left: 0, width: 0, top: 0, height: 0 });
  const labels = options.map((o) => o.label).join("|");
  useLayoutEffect(() => {
    const el = refs.current[value];
    if (el) setPill({ left: el.offsetLeft, width: el.offsetWidth, top: el.offsetTop, height: el.offsetHeight });
  }, [value, labels]);
  return (
    <div>
      {label && <Label>{label}</Label>}
      <div className={cx("relative gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800",
        fill ? "grid w-full auto-cols-fr grid-flow-col" : "inline-flex flex-wrap")}>
        <span className="absolute rounded-md bg-white shadow-sm transition-all duration-300 ease-out dark:bg-slate-950"
          style={pill} />
        {options.map((o) => (
          <button key={o.id} ref={(el) => { refs.current[o.id] = el; }} onClick={() => onChange(o.id)}
            className={cx("relative whitespace-nowrap rounded-md py-1.5 text-[13px] font-medium transition-colors duration-200", fill ? "px-2 text-center" : "px-3",
              value === o.id ? "text-brand-700 dark:text-brand-300"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100")}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Label({ children, hint }: { children: ReactNode; hint?: ReactNode }) {
  return (
    <div className="mb-1.5 flex items-baseline justify-between gap-2">
      <span className="text-[13px] font-semibold text-slate-700 dark:text-slate-300">{children}</span>
      {hint && <span className="text-xs text-slate-400">{hint}</span>}
    </div>
  );
}

export const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm outline-none transition " +
  "placeholder:text-slate-400 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 " +
  "dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100";

export function TextInput({ label, hint, value, onChange, placeholder, mono = true, maxLength }: {
  label?: string; hint?: ReactNode; value: string; onChange: (v: string) => void;
  placeholder?: string; mono?: boolean; maxLength?: number;
}) {
  return (
    <label className="block">
      {label && <Label hint={hint}>{label}</Label>}
      <input className={cx(inputClass, mono && "font-mono")} value={value} spellCheck={false}
        placeholder={placeholder} maxLength={maxLength} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

/** Example values to load with one click; the input itself always stays editable. */
export function Presets({ items, onPick, label = "Examples" }: {
  items: { label: string; value: string }[]; onPick: (v: string) => void; label?: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="mr-1 text-xs font-medium text-slate-400">{label}:</span>
      {items.map((it) => (
        <button key={it.label} onClick={() => onPick(it.value)}
          className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-xs text-slate-600 transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-brand-700 dark:hover:bg-brand-900/40">
          {it.label}
        </button>
      ))}
    </div>
  );
}

export function Metric({ label, value, tone = "default" }: {
  label: string; value: ReactNode; tone?: "default" | "good" | "bad";
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</div>
      <div className={cx("mt-1 text-2xl font-bold tabular-nums",
        tone === "good" && "text-emerald-600 dark:text-emerald-400",
        tone === "bad" && "text-red-600 dark:text-red-400",
        tone === "default" && "text-slate-900 dark:text-white")}>{value}</div>
    </div>
  );
}

/** A row of numbers in one strip, separated by thin lines. */
export function StatStrip({ items }: { items: { label: string; value: ReactNode; tone?: "default" | "good" | "bad" }[] }) {
  return (
    <div className="flex flex-wrap divide-x divide-slate-200 dark:divide-slate-800">
      {items.map((it) => (
        <div key={it.label} className="min-w-24 flex-1 px-4 first:pl-0">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{it.label}</div>
          <div className={cx("mt-0.5 text-[22px] font-bold tabular-nums transition-colors duration-300",
            it.tone === "good" ? "text-emerald-600 dark:text-emerald-400" : it.tone === "bad" ? "text-red-600 dark:text-red-400" : "text-slate-900 dark:text-white")}>{it.value}</div>
        </div>
      ))}
    </div>
  );
}

export function Alert({ tone, title, children }: {
  tone: "success" | "error" | "warning" | "info"; title?: ReactNode; children?: ReactNode;
}) {
  const styles = {
    success: ["border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200", CheckCircle2],
    error: ["border-red-200 bg-red-50 text-red-900 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200", XCircle],
    warning: ["border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200", AlertTriangle],
    info: ["border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-200", Info],
  } as const;
  const [cls, Icon] = styles[tone];
  return (
    <div className={cx("flex gap-3 rounded-lg border px-4 py-3 text-sm animate-fade-in", cls)}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0">{title && <div className="font-semibold">{title}</div>}{children && <div className={title ? "mt-0.5" : ""}>{children}</div>}</div>
    </div>
  );
}

/** A compile error with the source line and a caret under the column. */
export function ErrorBox({ error, source }: { error: ApiError; source?: string }) {
  const line = source !== undefined && error.line > 0 ? source.split("\n")[error.line - 1] : undefined;
  return (
    <Alert tone="error" title={<span>{error.message}</span>}>
      <div className="text-xs opacity-80">{error.kind} error{error.line > 0 && ` · line ${error.line}, column ${error.col}`}</div>
      {line !== undefined && (
        <pre className="mt-2 overflow-x-auto rounded-md bg-white/70 px-3 py-2 font-mono text-[13px] leading-5 text-slate-800 dark:bg-black/30 dark:text-slate-200">
          {line}{"\n"}<span className="text-red-600 dark:text-red-400">{" ".repeat(Math.max(error.col - 1, 0))}^</span>
        </pre>
      )}
    </Alert>
  );
}

export function Code({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <pre className={cx("overflow-x-auto rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 font-mono text-[13px] leading-6 text-slate-800",
      "dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200", className)}>{children}</pre>
  );
}

export function Loading({ lines = 3 }: { label?: string; lines?: number }) {
  return (
    <div className="space-y-2.5 py-3" aria-busy="true">
      {Array.from({ length: lines }, (_, i) => (
        <div key={i} className="skeleton h-4" style={{ width: `${92 - i * 17}%` }} />
      ))}
    </div>
  );
}

export function Pill({ children, tone = "slate" }: { children: ReactNode; tone?: "slate" | "brand" | "green" | "red" | "amber" }) {
  const t = {
    slate: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
    brand: "bg-brand-50 text-brand-700 dark:bg-brand-900/50 dark:text-brand-300",
    green: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
    red: "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300",
    amber: "bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  }[tone];
  return <span className={cx("inline-flex items-center rounded-md px-1.5 py-0.5 font-mono text-xs font-medium", t)}>{children}</span>;
}

export function Table({ head, rows, mono = false, highlight }: {
  head: ReactNode[]; rows: ReactNode[][]; mono?: boolean; highlight?: (i: number) => boolean;
}) {
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
      <table className={cx("w-full text-left text-[13px]", mono && "font-mono")}>
        <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-900 dark:text-slate-400">
          <tr>{head.map((h, i) => <th key={i} className="whitespace-nowrap px-3 py-2 font-semibold">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {rows.map((r, i) => (
            <tr key={i} className={cx("transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40",
              highlight?.(i) && "bg-amber-50 dark:bg-amber-900/20")}>
              {r.map((c, j) => <td key={j} className="px-3 py-1.5 align-top text-slate-700 dark:text-slate-300">{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
