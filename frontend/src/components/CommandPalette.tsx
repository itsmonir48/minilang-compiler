import { CornerDownLeft, Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { NAV } from "../lib/nav";
import { cx } from "./ui";

const ITEMS = NAV.flatMap((g) => g.items.map((i) => ({ ...i, group: g.group })));

/** Ctrl+K (or ⌘K, or "/") opens a search over every page; ↑ ↓ Enter to go. */
export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [i, setI] = useState(0);
  const nav = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  const hits = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return ITEMS.filter((it) => {
      const hay = `${it.title} ${it.group} ${it.text}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    });
  }, [q]);

  useEffect(() => { if (open) { setQ(""); setI(0); setTimeout(() => input.current?.focus(), 0); } }, [open]);
  useEffect(() => setI(0), [q]);
  if (!open) return null;

  const go = (path: string) => { nav(path); onClose(); };
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh]" onKeyDown={(e) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowDown") { e.preventDefault(); setI((x) => Math.min(x + 1, hits.length - 1)); }
      else if (e.key === "ArrowUp") { e.preventDefault(); setI((x) => Math.max(x - 1, 0)); }
      else if (e.key === "Enter" && hits[i]) go(hits[i].path);
    }}>
      <div className="absolute inset-0 animate-fade-in bg-slate-950/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-xl animate-page-in overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-3 border-b border-slate-200 px-4 dark:border-slate-800">
          <Search className="h-4 w-4 text-slate-400" />
          <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search pages: lexer, LL(1), dangling else, TAC…"
            className="h-12 flex-1 bg-transparent text-[15px] text-slate-900 outline-none placeholder:text-slate-400 dark:text-white" />
          <kbd className="rounded border border-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 dark:border-slate-700">ESC</kbd>
        </div>
        <div className="max-h-[50vh] overflow-y-auto p-2">
          {hits.length === 0 && <p className="px-3 py-6 text-center text-sm text-slate-400">No page matches “{q}”.</p>}
          {hits.map((it, k) => (
            <button key={it.path} onMouseEnter={() => setI(k)} onClick={() => go(it.path)}
              className={cx("flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors",
                k === i ? "bg-brand-50 dark:bg-brand-900/30" : "")}>
              <span className={cx("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                k === i ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400")}>
                <it.icon className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-slate-900 dark:text-white">{it.title}</span>
                <span className="block truncate text-xs text-slate-500">{it.text || "Overview of every page"}</span>
              </span>
              <span className="hidden text-[10.5px] font-semibold uppercase tracking-wider text-slate-400 sm:block">{it.group}</span>
              {k === i && <CornerDownLeft className="h-3.5 w-3.5 text-brand-500" />}
            </button>
          ))}
        </div>
        <div className="flex gap-4 border-t border-slate-200 px-4 py-2 text-[11px] text-slate-400 dark:border-slate-800">
          <span><b>↑ ↓</b> move</span><span><b>Enter</b> open</span><span><b>Esc</b> close</span>
        </div>
      </div>
    </div>
  );
}
