import { useEffect, useRef } from "react";
import { cx } from "./ui";

const TONE: Record<string, string> = {
  match: "text-emerald-700 dark:text-emerald-400",
  accept: "text-emerald-700 font-semibold dark:text-emerald-400",
  fail: "text-red-600 dark:text-red-400",
  error: "text-red-600 font-semibold dark:text-red-400",
  backtrack: "text-orange-600 dark:text-orange-400",
  print: "text-orange-600 dark:text-orange-400",
};

/** A list of trace lines; the current one is highlighted and kept in view. Click a line to jump. */
export function Trace({ lines, kinds, current, onPick, maxHeight = 420 }: {
  lines: string[]; kinds: string[]; current: number; onPick?: (i: number) => void; maxHeight?: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // scroll only inside this box (scrollIntoView would also scroll the page)
    const b = box.current;
    const el = b?.querySelector<HTMLElement>(`[data-i="${current}"]`);
    if (!b || !el) return;
    const top = el.offsetTop - b.offsetTop;
    if (top < b.scrollTop) b.scrollTo({ top: top - 8, behavior: "smooth" });
    else if (top + el.offsetHeight > b.scrollTop + b.clientHeight)
      b.scrollTo({ top: top + el.offsetHeight - b.clientHeight + 8, behavior: "smooth" });
  }, [current]);
  return (
    <div ref={box} style={{ maxHeight }}
      className="overflow-auto rounded-lg border border-slate-200 bg-slate-50 py-1.5 font-mono text-[12.5px] leading-[1.7] dark:border-slate-800 dark:bg-slate-950">
      {lines.map((l, i) => (
        <div key={i} data-i={i} onClick={() => onPick?.(i)}
          className={cx("cursor-pointer whitespace-pre px-3",
            i === current ? "bg-amber-100 ring-1 ring-inset ring-amber-400 dark:bg-amber-900/40"
              : "hover:bg-slate-100 dark:hover:bg-slate-900",
            i > current ? "text-slate-300 dark:text-slate-600" : (TONE[kinds[i]] ?? "text-slate-700 dark:text-slate-300"))}>
          <span className="mr-3 inline-block w-6 select-none text-right text-slate-300 dark:text-slate-600">{i + 1}</span>{l}
        </div>
      ))}
    </div>
  );
}
