import type { LL1Table as Table } from "../lib/api";
import { cx } from "./ui";

/** LL(1) table M[A, a]: multiply-defined entries red, `hit` (the entry used now) outlined. */
export function LL1Table({ table, hit }: { table: Table; hit?: [string, string] | null }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
      <table className="w-full font-mono text-[12.5px]">
        <thead>
          <tr className="bg-slate-50 dark:bg-slate-900">
            <th className="border-b border-r border-slate-200 px-3 py-2 text-left text-slate-500 dark:border-slate-800">M</th>
            {table.columns.map((c) => (
              <th key={c} className="border-b border-slate-200 px-3 py-2 text-left font-semibold text-slate-700 dark:border-slate-800 dark:text-slate-300">{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((r) => (
            <tr key={r.nonterminal} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
              <th className="border-r border-slate-200 bg-slate-50 px-3 py-2 text-left font-semibold text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">{r.nonterminal}</th>
              {r.cells.map((ps, i) => {
                const isHit = hit && hit[0] === r.nonterminal && hit[1] === table.columns[i];
                return (
                  <td key={i} className={cx("whitespace-nowrap px-3 py-2 align-top transition-colors",
                    ps.length > 1 ? "bg-red-50 font-semibold text-red-700 dark:bg-red-950/60 dark:text-red-300" : "text-slate-700 dark:text-slate-300",
                    isHit && "bg-amber-100 outline-2 -outline-offset-2 outline-amber-500 dark:bg-amber-900/50")}>
                    {ps.map((p) => <div key={p}>{p}</div>)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
