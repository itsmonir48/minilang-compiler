import { ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { useEffect, useState } from "react";
import { cx } from "./ui";

/**
 * Step controls: first / previous / play-pause / next / last, a slider, and a speed.
 * Keyboard: ← and → move one step, space plays or pauses (when focus is not in an input).
 */
export function StepPlayer({ count, value, onChange, label = "Step" }: {
  count: number; value: number; onChange: (i: number) => void; label?: string;
}) {
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(700);
  const last = Math.max(count - 1, 0);

  useEffect(() => {
    if (!playing) return;
    if (value >= last) { setPlaying(false); return; }
    const id = setTimeout(() => onChange(value + 1), speed);
    return () => clearTimeout(id);
  }, [playing, value, last, speed, onChange]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if (["INPUT", "TEXTAREA", "SELECT"].includes(tag) || (e.target as HTMLElement).isContentEditable) return;
      if (e.key === "ArrowRight") { onChange(Math.min(value + 1, last)); e.preventDefault(); }
      else if (e.key === "ArrowLeft") { onChange(Math.max(value - 1, 0)); e.preventDefault(); }
      else if (e.key === " ") { setPlaying((p) => !p); e.preventDefault(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [value, last, onChange]);

  const btn = "rounded-md p-1.5 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 dark:text-slate-300 dark:hover:bg-slate-800";
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center gap-0.5">
        <button className={btn} onClick={() => onChange(0)} disabled={value === 0} title="First"><ChevronFirst className="h-4 w-4" /></button>
        <button className={btn} onClick={() => onChange(Math.max(value - 1, 0))} disabled={value === 0} title="Previous (←)"><ChevronLeft className="h-4 w-4" /></button>
        <button onClick={() => { if (value >= last) onChange(0); setPlaying(!playing); }} title="Play / pause (space)"
          className="mx-1 flex h-8 w-8 items-center justify-center rounded-full bg-brand-600 text-white shadow-sm transition hover:bg-brand-700">
          {playing ? <Pause className="h-4 w-4" /> : <Play className="ml-0.5 h-4 w-4" />}
        </button>
        <button className={btn} onClick={() => onChange(Math.min(value + 1, last))} disabled={value >= last} title="Next (→)"><ChevronRight className="h-4 w-4" /></button>
        <button className={btn} onClick={() => onChange(last)} disabled={value >= last} title="Last"><ChevronLast className="h-4 w-4" /></button>
      </div>
      <input type="range" min={0} max={last} value={value} onChange={(e) => onChange(Number(e.target.value))}
        className="h-1.5 min-w-40 flex-1 cursor-pointer accent-brand-600" />
      <div className="text-sm tabular-nums text-slate-600 dark:text-slate-300">
        {label} <span className="font-semibold text-slate-900 dark:text-white">{value + 1}</span> / {count}
      </div>
      <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))}
        className={cx("rounded-md border border-slate-200 bg-transparent px-1.5 py-1 text-xs text-slate-600 dark:border-slate-700 dark:text-slate-300")}>
        <option value={1200}>0.5×</option><option value={700}>1×</option>
        <option value={350}>2×</option><option value={150}>4×</option>
      </select>
    </div>
  );
}
