import { useMemo, useState } from "react";
import { GrammarInput } from "../components/GrammarInput";
import { Graphviz } from "../components/Graphviz";
import { StepPlayer } from "../components/StepPlayer";
import { Trace } from "../components/Trace";
import { TreeView } from "../components/TreeView";
import { Alert, Card, ErrorBox, Loading, PageHeader, Pill, Presets, Segmented, Table, Tabs, TextInput, cx } from "../components/ui";
import { api, type BottomUpResult } from "../lib/api";
import { SAMPLE_INPUT } from "../lib/grammars";
import { useDarkMode, useDebounced, useRequest, useStored } from "../lib/hooks";

const EXPR = "E -> E + T | T\nT -> T * F | F\nF -> ( E ) | id\n";
type Method = "slr" | "clr" | "lalr";
const METHODS: { id: Method; label: string }[] = [
  { id: "slr", label: "SLR(1)" }, { id: "clr", label: "Canonical LR(1)" }, { id: "lalr", label: "LALR(1)" }];
const LR_SAMPLES = SAMPLE_INPUT;

function symbolsWithHandle(symbols: string[], handle: [number, number] | null, reduce: boolean) {
  return symbols.map((s, i) => {
    const inHandle = reduce && handle && handle[1] > 0 && i >= handle[0] && i < handle[0] + handle[1];
    return <span key={i} className={cx("rounded px-1.5 py-0.5 font-mono text-[13px]",
      inHandle ? "bg-amber-100 font-bold text-amber-900 ring-1 ring-amber-400 dark:bg-amber-900/50 dark:text-amber-100"
        : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300")}>{s}</span>;
  });
}

function ParseView({ d }: { d: BottomUpResult }) {
  const [k, setK] = useState<number | null>(null);
  const run = d.run!;
  const steps = run.steps;
  const cur = Math.min(k ?? steps.length - 1, steps.length - 1);
  const step = steps[cur];
  const lines = useMemo(() => {
    const st = steps.map((s) => s.states.join(" "));
    const sy = steps.map((s) => {
      const syms = [...s.symbols];
      if (s.kind === "reduce" && s.handle && s.handle[1]) {
        const [a, n] = s.handle;
        syms[a] = "[" + syms[a];
        syms[a + n - 1] += "]";
      }
      return syms.join(" ");
    });
    const in_ = steps.map((s) => s.input.join(" "));
    const w = [Math.max(...st.map((x) => x.length)), Math.max(...sy.map((x) => x.length)), Math.max(...in_.map((x) => x.length))];
    return steps.map((s, i) => `${st[i].padEnd(w[0])}  ${sy[i].padEnd(w[1])}  ${in_[i].padStart(w[2])}  ${s.action}`);
  }, [steps]);
  return (
    <div className="space-y-5">
      <StepPlayer count={steps.length} value={cur} onChange={setK} label="Move" />
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-slate-500">Move {cur + 1}:</span>
        <span className="font-mono font-semibold text-slate-900 dark:text-white">{step.action}</span>
        <span className="ml-3 text-slate-500">symbols</span>
        <span className="flex flex-wrap gap-1">{step.symbols.length ? symbolsWithHandle(step.symbols, step.handle, step.kind === "reduce") : <span className="text-slate-400">(empty)</span>}</span>
        <span className="ml-3 text-slate-500">input</span><Pill tone="brand">{step.input.join(" ")}</Pill>
      </div>
      <div className="grid gap-5 [&>*]:min-w-0 xl:grid-cols-[1fr_1.2fr]">
        <Card title="Trees on the stack" subtitle="after this move · every reduce puts the handle under a new node, so the tree grows from the leaves up">
          {step.forest.children.length
            ? <TreeView root={step.forest} hideRoot showAttrs={false} minHeight={260} />
            : <p className="py-10 text-center text-sm text-slate-400">The stack is empty.</p>}
        </Card>
        <Card title="Stack · Symbols · Input · Action" subtitle="the configuration before each move (Fig. 4.38); [ ] marks the handle">
          <Trace lines={lines} current={cur} onPick={setK} maxHeight={440}
            kinds={steps.map((s) => (s.kind === "reduce" ? "print" : s.kind === "accept" ? "accept" : s.kind === "error" ? "error" : ""))} />
        </Card>
      </div>
      {run.accepted && (
        <Card title="Rightmost derivation" subtitle="the reductions read from the last to the first: an LR parser finds a rightmost derivation in reverse">
          <pre className="overflow-x-auto font-mono text-[13px] leading-6 text-slate-700 dark:text-slate-300">
            {run.forms.map((f, i) => (i === 0 ? "     " : "⇒rm  ") + f).join("\n")}
          </pre>
        </Card>
      )}
    </div>
  );
}

function automatonDot(d: BottomUpResult, dark: boolean) {
  const fg = dark ? "#e2e8f0" : "#1e293b";
  const line = dark ? "#64748b" : "#94a3b8";
  const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  const out = [
    "digraph A { rankdir=LR; bgcolor=transparent; nodesep=0.3; ranksep=0.5;",
    `node [shape=box, style="rounded,filled", fillcolor="${dark ? "#0f172a" : "white"}", color="${line}", fontname="Helvetica", fontsize=10, fontcolor="${fg}"];`,
    `edge [fontname="Helvetica", fontsize=10, color="${line}", fontcolor="${dark ? "#93c5fd" : "#2b5fb3"}"];`,
  ];
  const conflictStates = new Set(d.conflicts.map((c) => c.state));
  d.states.forEach((items, i) => {
    const label = `I${i}\\n` + items.map((it) => esc(it) + "\\l").join("");
    const extra = conflictStates.has(i) ? `, color="#dc2626", penwidth=2` : "";
    out.push(`s${i} [label="${label}"${extra}];`);
  });
  for (const t of d.transitions) out.push(`s${t.from} -> s${t.to} [label="${esc(t.symbol)}"];`);
  out.push("}");
  return out.join("\n");
}

function ItemsView({ d }: { d: BottomUpResult }) {
  const dark = useDarkMode();
  const [graph, setGraph] = useState(false);
  const conflictStates = new Set(d.conflicts.map((c) => c.state));
  return (
    <div className="space-y-5">
      <Segmented value={graph ? "graph" : "cards"} onChange={(v) => setGraph(v === "graph")}
        options={[{ id: "cards", label: "Sets of items" }, { id: "graph", label: "Automaton" }]} />
      {graph ? <Card><div className="overflow-auto"><Graphviz dot={automatonDot(d, dark)} /></div></Card> : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {d.states.map((items, i) => (
            <div key={i} className={cx("rounded-xl border bg-white p-3 dark:bg-slate-900",
              conflictStates.has(i) ? "border-red-300 dark:border-red-800" : "border-slate-200 dark:border-slate-800")}>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="font-semibold text-slate-900 dark:text-white">I{i}</span>
                <span className="flex gap-1">
                  {d.merged_from && d.merged_from[i].length > 1 && <Pill tone="amber">merged {d.merged_from[i].join(" + ")}</Pill>}
                  {conflictStates.has(i) && <Pill tone="red">conflict</Pill>}
                </span>
              </div>
              <div className="space-y-0.5 font-mono text-[12px] text-slate-700 dark:text-slate-300">{items.map((it) => <div key={it}>{it}</div>)}</div>
              <div className="mt-2 flex flex-wrap gap-1 text-[11px] text-slate-500">
                {d.transitions.filter((t) => t.from === i).map((t) => <span key={t.symbol}>{t.symbol} → I{t.to}</span>)}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function TableView({ d }: { d: BottomUpResult }) {
  const t = d.table;
  const conflictCell = new Set(d.conflicts.map((c) => `${c.state}|${c.symbol}`));
  return (
    <div className="space-y-5">
      <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
        <table className="w-full font-mono text-[12.5px]">
          <thead className="bg-slate-50 dark:bg-slate-900">
            <tr>
              <th rowSpan={2} className="border-b border-r border-slate-200 px-3 py-1.5 text-slate-500 dark:border-slate-800">State</th>
              <th colSpan={t.terminals.length} className="border-b border-r border-slate-200 px-3 py-1.5 text-slate-600 dark:border-slate-800 dark:text-slate-300">ACTION</th>
              <th colSpan={t.nonterminals.length} className="border-b border-slate-200 px-3 py-1.5 text-slate-600 dark:border-slate-800 dark:text-slate-300">GOTO</th>
            </tr>
            <tr>
              {t.terminals.map((a, i) => <th key={a} className={cx("border-b border-slate-200 px-3 py-1.5 font-semibold text-slate-700 dark:border-slate-800 dark:text-slate-300", i === t.terminals.length - 1 && "border-r")}>{a}</th>)}
              {t.nonterminals.map((a) => <th key={a} className="border-b border-slate-200 px-3 py-1.5 font-semibold text-slate-700 dark:border-slate-800 dark:text-slate-300">{a}</th>)}
            </tr>
          </thead>
          <tbody>
            {t.rows.map((r) => (
              <tr key={r.state} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                <th className="border-r border-slate-200 bg-slate-50 px-3 py-1 font-semibold text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">{r.state}</th>
                {r.action.map((a, i) => (
                  <td key={i} className={cx("px-3 py-1 text-center",
                    conflictCell.has(`${r.state}|${t.terminals[i]}`) ? "bg-red-50 font-bold text-red-700 dark:bg-red-950/60 dark:text-red-300"
                      : a.startsWith("s") ? "text-brand-700 dark:text-brand-300" : a === "acc" ? "font-bold text-emerald-600" : "text-orange-600 dark:text-orange-400",
                    i === t.terminals.length - 1 && "border-r border-slate-200 dark:border-slate-800")}>{a}</td>
                ))}
                {r.goto.map((g, i) => <td key={i} className="px-3 py-1 text-center text-slate-600 dark:text-slate-400">{g ?? ""}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Card title="Productions" subtitle="rN in the table reduces by production N">
        <div className="grid gap-x-6 gap-y-0.5 font-mono text-[13px] sm:grid-cols-2">
          {d.productions.map((p, i) => <div key={i}><span className="mr-2 text-slate-400">{i === 0 ? "  " : `r${i}`}</span>{p}</div>)}
        </div>
      </Card>
      {d.conflicts.length === 0
        ? <Alert tone="success" title="No conflicts: every cell has at most one action." />
        : <Card title={`${d.conflicts.length} conflict${d.conflicts.length > 1 ? "s" : ""}`} subtitle="red cells; each shows how it was resolved (the table keeps the chosen action)">
          <Table head={["State", "Symbol", "Kind", "Actions", "Resolved", "Why"]} rows={d.conflicts.map((c) => [
            c.state, <code>{c.symbol}</code>, <Pill tone={c.kind === "reduce/reduce" ? "red" : "amber"}>{c.kind}{c.from_merge ? " (from merging)" : ""}</Pill>,
            <span className="font-mono">{c.candidates.join(" / ")}</span>, <b className="font-mono">{c.chosen ?? "error"}</b>,
            <span className="text-xs">{c.reason}</span>])} />
        </Card>}
    </div>
  );
}

function CompareView({ d }: { d: BottomUpResult }) {
  return (
    <div className="space-y-4">
      <Table head={["Table", "States", "Conflicts", "Settled by default", "Settled by precedence", "From merging", "Grammar is in the class"]}
        rows={d.compare.map((c) => [<b>{c.method}</b>, c.states, c.conflicts, c.by_default, c.by_precedence, c.from_merge,
          <Pill tone={c.in_class ? "green" : "red"}>{c.in_class ? "yes" : "no"}</Pill>])} />
      <p className="text-sm text-slate-500">SLR and LALR always have the same number of states (the LR(0) automaton); canonical LR(1) often has more, because states that differ only in lookaheads stay apart. LALR merges them back, which can create reduce/reduce conflicts but never new shift/reduce ones.</p>
    </div>
  );
}

function TopVsBottom() {
  const [expr, setExpr] = useStored("bu:vs", "id+id*id");
  const de = useDebounced(expr, 300);
  const td = useRequest(() => api.topdown("E  -> T E'\nE' -> + T E' | ε\nT  -> F T'\nT' -> * F T' | ε\nF  -> ( E ) | id\n", "ll1", de, true), [de]);
  const bu = useRequest(() => api.bottomup(EXPR, "slr", de), [de]);
  return (
    <div className="space-y-5">
      <Card>
        <div className="space-y-3">
          <TextInput label="Expression" value={expr} onChange={setExpr} placeholder="e.g. id+id*id" />
          <Presets items={["id+id*id", "(id+id)*id", "id*id+id"].map((v) => ({ label: v, value: v }))} onPick={setExpr} />
        </div>
      </Card>
      <div className="grid gap-5 [&>*]:min-w-0 xl:grid-cols-2">
        <Card title="Top-down: table-driven LL(1)" subtitle="grammar E → T E' …; the tree grows from the root; a leftmost derivation">
          {!td.data ? <Loading /> : td.data.error && !td.data.steps ? <ErrorBox error={td.data.error} source={de} /> : td.data.steps && (<>
            <Trace lines={td.data.steps.map((s) => `${(s.stack ?? []).join(" ").padEnd(14)} ${s.input.padStart(16)}  ${s.action.replace("output ", "")}`)}
              kinds={td.data.steps.map((s) => s.kind)} current={td.data.steps.length - 1} maxHeight={360} />
            <p className="mt-2 text-sm text-slate-500">{td.data.steps.length} moves · {td.data.accepted ? "accepted" : "rejected"}</p>
          </>)}
        </Card>
        <Card title="Bottom-up: SLR" subtitle="grammar E → E + T …; the tree grows from the leaves; a rightmost derivation in reverse">
          {!bu.data ? <Loading /> : bu.data.error ? <ErrorBox error={bu.data.error} source={de} /> : bu.data.run && (<>
            <Trace lines={bu.data.run.steps.map((s) => `${s.states.join(" ").padEnd(12)} ${s.symbols.join(" ").padEnd(10)} ${s.input.join(" ").padStart(14)}  ${s.action}`)}
              kinds={bu.data.run.steps.map((s) => (s.kind === "reduce" ? "print" : s.kind))} current={bu.data.run.steps.length - 1} maxHeight={360} />
            <p className="mt-2 text-sm text-slate-500">{bu.data.run.steps.length} moves · {bu.data.run.accepted ? "accepted" : "rejected"}</p>
          </>)}
        </Card>
      </div>
    </div>
  );
}

type Tab = "parse" | "items" | "table" | "compare" | "vs";

export default function BottomUp() {
  const [name, setName] = useStored<string | null>("bu:name", "expr");
  const [text, setText] = useStored("bu:text", EXPR);
  const [method, setMethod] = useStored<Method>("bu:method", "slr");
  const [inputs, setInputs] = useStored<Record<string, string>>("bu:inputs", {});
  const [tab, setTab] = useStored<Tab>("bu:tab", "parse");
  const key = name ?? "custom";
  const input = inputs[key] ?? LR_SAMPLES[key] ?? "";
  const dt = useDebounced(text, 350), di = useDebounced(input, 300);
  const { data } = useRequest(() => api.bottomup(dt, method, di), [dt, method, di]);
  const grammarError = data?.error && !data.states;

  return (
    <>
      <PageHeader eyebrow="Syntax analysis" title="Bottom-Up Parsing"
        description="One shift-reduce parser, three tables: SLR, canonical LR(1) and LALR. See the sets of items, the automaton, the ACTION/GOTO table with its conflicts, and the parse tree growing from the leaves up."
        chips={["4.5 Shift-reduce, handles", "4.6 LR(0) items, SLR", "4.7 LR(1), LALR", "4.8 Precedence, dangling else"]} />

      <div className="grid gap-5 [&>*]:min-w-0 xl:grid-cols-[1.1fr_1fr]">
        <Card><GrammarInput name={name} text={text} onPick={(n, t) => { setName(n); setText(t); }} onChange={(t) => { setText(t); setName(null); }} />
          <p className="mt-3 text-xs text-slate-500">Precedence lines are allowed, as in Yacc: <code>%left + -</code>, <code>%right ^</code>, <code>%nonassoc &lt;</code> (later lines bind tighter).</p>
        </Card>
        <Card>
          <div className="space-y-4">
            <Segmented label="Table" value={method} onChange={setMethod} options={METHODS} />
            <TextInput label="Input string" hint="terminals may be written without blanks" value={input}
              onChange={(v) => setInputs({ ...inputs, [key]: v })} placeholder="e.g. id+id*id" />
            {!data ? <Loading /> : grammarError ? <ErrorBox error={data.error!} source={dt} /> : (<>
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="rounded-lg bg-slate-50 py-2 dark:bg-slate-800/60"><div className="text-xs text-slate-500">States</div><div className="text-xl font-bold">{data.states.length}</div></div>
                <div className="rounded-lg bg-slate-50 py-2 dark:bg-slate-800/60"><div className="text-xs text-slate-500">Conflicts</div><div className={cx("text-xl font-bold", data.conflicts.length ? "text-red-600" : "text-emerald-600")}>{data.conflicts.length}</div></div>
                <div className="rounded-lg bg-slate-50 py-2 dark:bg-slate-800/60"><div className="text-xs text-slate-500">Moves</div><div className="text-xl font-bold">{data.run?.steps.length ?? "–"}</div></div>
              </div>
              {data.error && <ErrorBox error={data.error} source={di} />}
              {data.run && (data.run.accepted
                ? <Alert tone="success" title={`Accepted in ${data.run.steps.length} moves.`} />
                : data.run.error && <ErrorBox error={data.run.error} source={di} />)}
              {data.conflicts.length > 0 && <Alert tone={data.conflicts.every((c) => c.by_precedence) ? "info" : "warning"}
                title={data.conflicts.every((c) => c.by_precedence) ? "All conflicts are settled by the precedence declarations." : "The table has conflicts settled by a default rule."}>
                See the ACTION / GOTO tab.</Alert>}
            </>)}
          </div>
        </Card>
      </div>

      {data && !grammarError && (
        <div className="mt-8">
          <Tabs<Tab> value={tab} onChange={setTab} tabs={[
            { id: "parse", label: "Shift-reduce" }, { id: "items", label: "Items & automaton" },
            { id: "table", label: `ACTION / GOTO${data.conflicts.length ? ` (${data.conflicts.length} conflicts)` : ""}` },
            { id: "compare", label: "SLR vs CLR vs LALR" }, { id: "vs", label: "Top-down vs bottom-up" }]} />
          {tab === "parse" && (data.run ? <ParseView key={`${dt}|${method}|${di}`} d={data} /> : <Alert tone="info" title="Type an input string to see the shift-reduce moves." />)}
          {tab === "items" && <ItemsView d={data} />}
          {tab === "table" && <TableView d={data} />}
          {tab === "compare" && <CompareView d={data} />}
          {tab === "vs" && <TopVsBottom />}
        </div>
      )}
    </>
  );
}
