import { ChevronsLeft, ChevronsRight } from "lucide-react";
import type { ReactNode } from "react";
import { useStored } from "../lib/hooks";
import { cx } from "./ui";

/**
 * Two-pane layout of the tool pages (like an online playground): the input on the left
 * stays in view (sticky, scrolls on its own), the results fill the rest. The input
 * pane can be folded away to give the results the full width; the choice is kept.
 * On narrow screens the two panes are stacked.
 */
export function Workspace({ side, children, sideWidth = 420, id }: {
  side: ReactNode; children: ReactNode; sideWidth?: number; id: string;
}) {
  const [folded, setFolded] = useStored(`ws:${id}:folded`, false);
  return (
    <div className="grid gap-6 transition-[grid-template-columns] duration-300 ease-out xl:grid-cols-[var(--ws-side)_minmax(0,1fr)]"
      style={{ ["--ws-side" as string]: folded ? "44px" : `${sideWidth}px` }}>
      <aside className="min-w-0 xl:sticky xl:top-[72px] xl:max-h-[calc(100vh-88px)] xl:self-start">
        {folded ? (
          <button onClick={() => setFolded(false)} title="Show the input"
            className="hidden h-40 w-11 flex-col items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-slate-500 shadow-sm transition hover:border-brand-300 hover:text-brand-700 xl:flex dark:border-slate-800 dark:bg-slate-900 dark:hover:border-brand-700 dark:hover:text-brand-300">
            <ChevronsRight className="h-4 w-4" />
            <span className="text-[11px] font-semibold uppercase tracking-wider [writing-mode:vertical-rl]">Input</span>
          </button>
        ) : null}
        <div className={cx("space-y-4 xl:max-h-[calc(100vh-88px)] xl:overflow-y-auto xl:pr-1", folded && "xl:hidden")}>
          <div className="hidden justify-end xl:flex">
            <button onClick={() => setFolded(true)} title="Hide the input (more room for the results)"
              className="-mb-2 flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200">
              <ChevronsLeft className="h-3.5 w-3.5" />hide input
            </button>
          </div>
          {side}
        </div>
      </aside>
      <section className="min-w-0 space-y-5 animate-fade-in">{children}</section>
    </div>
  );
}
