import { Check, ChevronRight, Clock, Minus, Play, TerminalSquare, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { CodeEditor } from "../components/CodeEditor";
import { StepPlayer } from "../components/StepPlayer";
import { TreeView } from "../components/TreeView";
import { Alert, Card, ErrorBox, Loading, PageHeader, Panel, StatStrip, Pill, Presets, Segmented, Table, Tabs, cx } from "../components/ui";
import { Workspace } from "../components/Workspace";
import { api, type CompileResult } from "../lib/api";
import { useDebounced, useRequest, useStored } from "../lib/hooks";

const DEFAULT = `// Factorial of 5 with a while loop.
int n; int fact;
n = 5; fact = 1;
while (n > 1) {
    fact = fact * n;
    n = n - 1;
}
if (fact >= 100 && !(n == 0)) print(fact); else print(0);
`;

type StageState = "done" | "error" | "skipped";

function Pipeline({ stages }: { stages: { name: string; state: StageState }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      {stages.map((s, i) => (
        <div key={s.name} className="flex items-center gap-1.5">
          {i > 0 && <ChevronRight className="h-3.5 w-3.5 text-slate-300 dark:text-slate-600" />}
          <div className={cx("flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[12.5px] font-medium transition-colors duration-300",
            s.state === "done" && "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300",
            s.state === "error" && "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300",
            s.state === "skipped" && "border-dashed border-slate-300 text-slate-400 dark:border-slate-700")}>
            {s.state === "done" ? <Check className="h-3.5 w-3.5" /> : s.state === "error" ? <X className="h-3.5 w-3.5" /> : <Minus className="h-3.5 w-3.5" />}
            {s.name}
          </div>
        </div>
      ))}
    </div>
  );
}

function stagesOf(d: CompileResult) {
  const st = (ok: boolean | null | undefined): StageState => (ok === null || ok === undefined ? "skipped" : ok ? "done" : "error");
  const front = d.stages.lexer && d.stages.parser;
  return [
    { name: "Lexer", state: st(d.stages.lexer) },
    { name: "Parser", state: st(d.stages.parser) },
    { name: "Semantic check", state: st(d.stages.semantic) },
    { name: "Three-address code", state: st(d.tac ? true : null) },
    { name: "Run", state: d.run ? st(!d.run.error) : "skipped" as StageState },
  ].map((s, i) => (i >= 2 && !front && s.state !== "error" ? { ...s, state: "skipped" as StageState } : s));
}

function Console({ d }: { d: CompileResult }) {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950 shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-400"><TerminalSquare className="h-4 w-4" />Output</div>
        {d.run && <div className="text-[11px] text-slate-500">{d.run.steps} instructions executed</div>}
      </div>
      <pre className="max-h-64 min-h-28 overflow-auto px-4 py-3 font-mono text-[13.5px] leading-6 text-emerald-300">
        {!d.run ? <span className="text-slate-500">The program has errors, so it was not run.</span>
          : <>{d.run.output.join("\n")}{d.run.output.length === 0 && !d.run.error && <span className="text-slate-500">(no output)</span>}
            {d.run.error && <span className="block text-red-400">runtime error, line {d.run.error.line}: {d.run.error.message}</span>}</>}
      </pre>
    </div>
  );
}

function Scopes({ d }: { d: CompileResult }) {
  if (!d.scopes) return <Alert tone="info" title="The semantic check did not run">Fix the syntax errors first: with an incomplete tree the names cannot be checked.</Alert>;
  return (
    <div className="space-y-3">
      {d.scopes.map((s) => (
        <div key={s.id} style={{ marginLeft: s.depth * 28 }}>
          <Card padded={false} title={<span className="flex items-center gap-2">Scope {s.id}<Pill tone="brand">{s.line === 0 ? "program" : `block at line ${s.line}`}</Pill></span>}
            subtitle={s.parent === null ? "global: the outermost table" : `enclosing table: scope ${s.parent} (lookups that fail here continue there)`}>
            {s.symbols.length === 0 ? <p className="px-5 py-3 text-sm text-slate-400">No declarations in this block.</p> : (
              <Table mono head={["Name", "Type", "Declared at", "Name in TAC"]}
                rows={s.symbols.map((y) => [<b>{y.name}</b>, <Pill tone={y.type === "float" ? "amber" : "slate"}>{y.type}</Pill>, `${y.line}:${y.col}`,
                  y.unique !== y.name ? <span>{y.unique} <span className="text-xs text-slate-400">(shadows an outer {y.name})</span></span> : y.unique])} />
            )}
          </Card>
        </div>
      ))}
      <p className="text-xs text-slate-500">Each block gets its own table linked to the enclosing one (2.7). A name declared again inside a block gets a new TAC name, so the inner and outer variables never mix.</p>
    </div>
  );
}

function TacListing({ code, current }: { code: { text: string; label: boolean }[]; current?: number }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const b = box.current, el = b?.querySelector<HTMLElement>(`[data-pc="${current}"]`);
    if (!b || !el) return;
    const top = el.offsetTop - b.offsetTop;
    if (top < b.scrollTop || top > b.scrollTop + b.clientHeight - 30) b.scrollTo({ top: top - b.clientHeight / 2, behavior: "smooth" });
  }, [current]);
  return (
    <div ref={box} className="max-h-[480px] overflow-auto rounded-lg border border-slate-200 bg-slate-50 py-2 font-mono text-[13px] leading-[1.75] dark:border-slate-800 dark:bg-slate-950">
      {code.map((q, i) => (
        <div key={i} data-pc={i} className={cx("flex whitespace-pre px-3", i === current && "bg-amber-100 ring-1 ring-inset ring-amber-400 dark:bg-amber-900/40")}>
          <span className="mr-4 w-6 shrink-0 select-none text-right text-slate-300 dark:text-slate-600">{i}</span>
          {q.label ? <span className="font-semibold text-violet-600 dark:text-violet-400">{q.text}</span>
            : <span className="pl-6 text-slate-800 dark:text-slate-200">{colorTac(q.text)}</span>}
        </div>
      ))}
    </div>
  );
}

function colorTac(text: string) {
  return text.split(/(\bgoto\b|\bif\b|\bprint\b|\bminus\b|\bL\d+\b|\bt\d+\b|\(int\)|\(float\))/).map((p, i) =>
    /^(goto|if|print|minus)$/.test(p) ? <span key={i} className="text-pink-600 dark:text-pink-400">{p}</span>
      : /^L\d+$/.test(p) ? <span key={i} className="text-violet-600 dark:text-violet-400">{p}</span>
        : /^t\d+$/.test(p) ? <span key={i} className="text-orange-600 dark:text-orange-400">{p}</span>
          : /^\((int|float)\)$/.test(p) ? <span key={i} className="text-sky-600 dark:text-sky-400">{p}</span> : p);
}

function Tac({ d }: { d: CompileResult }) {
  const [view, setView] = useState<"listing" | "quads">("listing");
  if (!d.tac) return <Alert tone="info" title="No three-address code">Code is generated only for a program without errors.</Alert>;
  const instrs = d.tac.filter((q) => !q.label).length;
  return (
    <Card title="Three-address code" subtitle={`${instrs} instructions · temporaries t1, t2 … · labels L1, L2 … · && and || compile to jumps (short-circuit)`}
      actions={<Segmented value={view} onChange={setView} options={[{ id: "listing", label: "Listing" }, { id: "quads", label: "Quadruples" }]} />}>
      {view === "listing" ? <TacListing code={d.tac} /> : (
        <Table mono head={["#", "op", "arg1", "arg2", "result"]} rows={d.tac.map((q, i) => [i, q.op, q.arg1, q.arg2, q.result])} />
      )}
    </Card>
  );
}

function Execution({ d }: { d: CompileResult }) {
  const [k, setK] = useState(0);
  const trace = d.run?.trace ?? [];
  const cur = Math.min(k, Math.max(trace.length - 1, 0));
  const memory = useMemo(() => {
    const m: Record<string, string> = {};
    for (let i = 0; i <= cur && i < trace.length; i++) Object.assign(m, trace[i].changed);
    return m;
  }, [trace, cur]);
  const printed = trace.slice(0, cur + 1).filter((s) => s.output !== null).map((s) => s.output);
  if (!d.run || !d.tac) return <Alert tone="info" title="Nothing to run">The program runs once it has no errors.</Alert>;
  if (trace.length === 0) return <Alert tone="info" title="The program has no instructions." />;
  const step = trace[cur];
  const vars = Object.entries(memory).filter(([n]) => !/^t\d+$/.test(n));
  const temps = Object.entries(memory).filter(([n]) => /^t\d+$/.test(n));
  return (
    <div className="space-y-5">
      <StepPlayer count={trace.length} value={cur} onChange={setK} label="Instruction" />
      {d.run.steps > trace.length && <Alert tone="info">Showing the first {trace.length} of {d.run.steps} executed instructions.</Alert>}
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-slate-500">pc = {step.pc}:</span>
        <span className="font-mono font-semibold text-slate-900 dark:text-white">{step.instruction}</span>
        {Object.entries(step.changed).map(([n, v]) => <Pill key={n} tone="amber">{n} ← {v}</Pill>)}
        {step.output !== null && <Pill tone="green">prints {step.output}</Pill>}
      </div>
      <div className="grid gap-5 [&>*]:min-w-0 xl:grid-cols-[1.3fr_1fr]">
        <Card title="Three-address code" subtitle="the instruction at the program counter is highlighted">
          <TacListing code={d.tac} current={step.pc} />
        </Card>
        <div className="space-y-5">
          <Card title="Variables" subtitle="values after this instruction">
            {vars.length ? <Table mono head={["Variable", "Value"]} rows={vars.map(([n, v]) => [<b>{n}</b>, <span className={n in step.changed ? "font-bold text-amber-600 dark:text-amber-400" : ""}>{v}</span>])} />
              : <p className="text-sm text-slate-400">No variable has a value yet.</p>}
            {temps.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5 text-xs text-slate-500">Temporaries: {temps.map(([n, v]) => <Pill key={n}>{n} = {v}</Pill>)}</div>}
          </Card>
          <Card title="Output so far">
            <pre className="min-h-12 rounded-lg bg-slate-950 px-4 py-2 font-mono text-[13px] text-emerald-300">{printed.join("\n") || " "}</pre>
          </Card>
        </div>
      </div>
    </div>
  );
}

type Tab = "ast" | "symbols" | "tac" | "exec" | "errors";

export default function Compiler() {
  const [source, setSource] = useStored("compiler:src", DEFAULT);
  const [tab, setTab] = useStored<Tab>("compiler:tab", "ast");
  const [positions, setPositions] = useState(false);
  const examples = useRequest(api.examples, []);
  const src = useDebounced(source, 350);
  const { data, loading } = useRequest(() => api.compile(src), [src]);
  const problems = (data?.errors.length ?? 0) + (data?.warnings.length ?? 0);

  return (
    <>
      <PageHeader eyebrow="MiniLang compiler" title="Compiler"
        description="Compile and run a whole MiniLang program: tokens, syntax tree, symbol tables, semantic check, three-address code, and the output. Every error of a stage is found in one run."
        chips={["2.4 Recursive descent", "2.7 Symbol tables", "2.8 Three-address code", "4.1.4 Panic-mode recovery"]} />

      <Workspace id="compiler" side={<>
        <Card title="Program" subtitle="Type freely, or load an example."
          actions={loading ? <span className="flex items-center gap-1.5 text-xs text-slate-400"><Clock className="h-3.5 w-3.5 animate-pulse" />compiling…</span>
            : <span className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400"><Play className="h-3.5 w-3.5" />runs as you type</span>}>
          <div className="space-y-4">
            {examples.data && <Presets items={examples.data.map((e) => ({ label: e.name, value: e.source }))} onPick={setSource} />}
            <CodeEditor value={source} onChange={setSource} height="calc(100vh - 360px)" />
          </div>
        </Card>
        {data && (data.errors.length > 0
          ? <Alert tone="error" title={`${data.errors.length} error${data.errors.length > 1 ? "s" : ""}: the program cannot run`}>
            {data.errors.slice(0, 3).map((e, i) => <div key={i} className="mt-1 font-mono text-xs">line {e.line}: {e.message}</div>)}
            {data.errors.length > 3 && <div className="mt-1 text-xs">… see the Errors tab</div>}
          </Alert>
          : data.warnings.length > 0 && <Alert tone="warning" title={`${data.warnings.length} warning${data.warnings.length > 1 ? "s" : ""}`}>
            {data.warnings.map((w, i) => <div key={i} className="mt-1 font-mono text-xs">line {w.line}: {w.message}</div>)}</Alert>)}
      </>}>
        <Card>
          {data ? <div className="space-y-4">
            <Pipeline stages={stagesOf(data)} />
            <div className="border-t border-slate-100 pt-4 dark:border-slate-800">
              <StatStrip items={[
                { label: "Tokens", value: data.tokens }, { label: "Statements", value: data.statements },
                { label: "Errors", value: data.errors.length, tone: data.errors.length ? "bad" : "good" },
                { label: "Warnings", value: data.warnings.length },
                { label: "Executed", value: data.run?.steps ?? "–" }]} />
            </div>
          </div> : <Loading lines={2} />}
        </Card>
        {data ? <Console d={data} /> : <Loading />}
      {data && (
        <div className="pt-2">
          <Tabs<Tab> value={tab} onChange={setTab} tabs={[
            { id: "ast", label: "Syntax tree" }, { id: "symbols", label: "Symbol tables" },
            { id: "tac", label: "Three-address code" }, { id: "exec", label: "Execution" },
            { id: "errors", label: `Errors & warnings${problems ? ` (${problems})` : ""}` }]} />
          <Panel id={tab}>
          {tab === "ast" && (
            <Card title="Abstract syntax tree" subtitle="statements under Program; operators are interior nodes; names and numbers are leaves"
              actions={<label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                <input type="checkbox" checked={positions} onChange={(e) => setPositions(e.target.checked)} className="accent-brand-600" />line:col</label>}>
              {data.ast.children.length
                ? <TreeView root={data.ast} alignLeaves={false} showAttrs={positions} minHeight={300} />
                : <p className="py-6 text-center text-sm text-slate-400">No statements.</p>}
            </Card>
          )}
          {tab === "symbols" && <Scopes d={data} />}
          {tab === "tac" && <Tac d={data} />}
          {tab === "exec" && <Execution key={src} d={data} />}
          {tab === "errors" && (problems === 0
            ? <Alert tone="success" title="No errors and no warnings." />
            : <div className="space-y-4">
              {[...data.errors, ...data.warnings].sort((a, b) => a.line - b.line || a.col - b.col).map((e, i) => {
                const rc = data.recoveries.find((r) => r.error.line === e.line && r.error.col === e.col && r.error.message === e.message);
                return (
                  <div key={i} className="space-y-2">
                    {e.kind === "warning"
                      ? <Alert tone="warning" title={e.message}><span className="text-xs">warning · line {e.line}, column {e.col}</span></Alert>
                      : <ErrorBox error={e} source={src} />}
                    {rc && (
                      <div className="ml-7 flex flex-wrap items-center gap-1.5 text-sm text-slate-600 dark:text-slate-400">
                        <span className="font-medium">Panic mode:</span>
                        {rc.skipped.length ? <>skipped {rc.skipped.map((t, j) => <Pill key={j} tone="red">{t}</Pill>)}</> : <span>skipped nothing</span>}
                        <span>→ resumed at</span><Pill tone="green">{rc.resumed_at}</Pill>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>)}
          </Panel>
        </div>
      )}
      </Workspace>
    </>
  );
}
