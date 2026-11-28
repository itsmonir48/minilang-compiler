import { useState } from "react";
import { GrammarInput } from "../components/GrammarInput";
import { LL1Table } from "../components/LL1Table";
import { StepPlayer } from "../components/StepPlayer";
import { Trace } from "../components/Trace";
import { TreeView } from "../components/TreeView";
import { Alert, Card, Code, ErrorBox, Loading, PageHeader, Pill, Segmented, Table, TextInput } from "../components/ui";
import { Workspace } from "../components/Workspace";
import { api } from "../lib/api";
import { SAMPLE_INPUT } from "../lib/grammars";
import { useDebounced, useRequest, useStored } from "../lib/hooks";

const EXPR_LL1 = "E  -> T E'\nE' -> + T E' | ε\nT  -> F T'\nT' -> * F T' | ε\nF  -> ( E ) | id\n";
type Method = "backtrack" | "predictive" | "ll1";
const METHODS: { id: Method; label: string }[] = [
  { id: "backtrack", label: "Backtracking" }, { id: "predictive", label: "Predictive recursive descent" },
  { id: "ll1", label: "Table-driven LL(1)" }];

export default function TopDown() {
  const [name, setName] = useStored<string | null>("td:name", "expr_ll1");
  const [text, setText] = useStored("td:text", EXPR_LL1);
  const [method, setMethod] = useStored<Method>("td:method", "ll1");
  const [inputs, setInputs] = useStored<Record<string, string>>("td:inputs", {});
  const [useFixed, setUseFixed] = useState(true);
  const [k, setK] = useState<number | null>(null);
  const key = name ?? "custom";
  const input = inputs[key] ?? SAMPLE_INPUT[key] ?? "";
  const dt = useDebounced(text, 350), di = useDebounced(input, 300);
  const { data, loading } = useRequest(() => api.topdown(dt, method, di, useFixed), [dt, method, di, useFixed]);
  const cmp = useRequest(() => api.compare(dt, di), [dt, di]);
  const reset = () => setK(null);

  const steps = data?.steps ?? [];
  const cur = Math.min(k ?? steps.length - 1, Math.max(steps.length - 1, 0));
  const step = steps[cur];

  let lines: string[] = [];
  if (method === "ll1") {
    const st = steps.map((s) => (s.stack ?? []).join(" "));
    const ws = Math.max(0, ...st.map((s) => s.length)), wi = Math.max(0, ...steps.map((s) => s.input.length));
    lines = steps.map((s, i) => `${st[i].padEnd(ws)}  ${s.input.padStart(wi)}  ${s.action.replace("output ", "")}`);
  } else lines = steps.map((s) => "  ".repeat(s.depth) + s.action);

  return (
    <>
      <PageHeader eyebrow="Syntax analysis" title="Top-Down Parsing"
        description="Three top-down parsers on the same grammar and input, step by step. The parse tree grows from the root down, in leftmost-derivation order."
        chips={["4.4.1 Recursive descent", "4.4.1 Backtracking", "4.4.4 Table-driven LL(1)"]} />

      <Workspace id="topdown" side={<>
        <Card>
          <div className="space-y-4">
            <Segmented label="Method" value={method} onChange={(m) => { setMethod(m); reset(); }} options={METHODS} />
            <TextInput label="Input string" hint="terminals may be written without blanks" value={input}
              onChange={(v) => { setInputs({ ...inputs, [key]: v }); reset(); }} placeholder="e.g. id+id*id" />
            {data?.refusal && (
              <Alert tone="warning" title={`${METHODS.find((m) => m.id === method)!.label} cannot be used on this grammar`}>
                <p className="mt-1">{data.refusal.reason}.</p>
                {data.refusal.suggestion
                  ? <>
                    <p className="mt-2 font-medium">Transformed grammar (left recursion removed, then left factored):</p>
                    <pre className="mt-1 rounded bg-white/60 px-2 py-1 font-mono text-xs dark:bg-black/30">{data.refusal.suggestion}</pre>
                    {data.refusal.suggestion_ok
                      ? <label className="mt-2 flex items-center gap-2"><input type="checkbox" className="accent-brand-600" checked={useFixed}
                        onChange={(e) => { setUseFixed(e.target.checked); reset(); }} />Use the transformed grammar</label>
                      : <p className="mt-2">The transformed grammar is still not suitable for this method (an ambiguous grammar never becomes LL(1)). Backtracking may still work.</p>}
                  </>
                  : <p className="mt-2">Removing left recursion and left factoring do not change this grammar. Try backtracking, or rewrite the grammar by hand.</p>}
              </Alert>
            )}
            {data?.error && !data.steps && <ErrorBox error={data.error} source={di} />}
            {data?.steps && (data.accepted
              ? <Alert tone="success" title={`Accepted in ${steps.length} steps.`} />
              : <>{data.error && <ErrorBox error={data.error} source={di} />}</>)}
          </div>
        </Card>
        <Card><GrammarInput name={name} text={text}
          onPick={(n, t) => { setName(n); setText(t); reset(); }} onChange={(t) => { setText(t); setName(null); reset(); }} /></Card>
      </>}>

      {loading && !data ? <Loading lines={6} /> : !step ? (
        <Alert tone="info" title="Nothing to show yet">Choose a grammar and type an input string on the left.</Alert>
      ) : (
        <div className="space-y-5">
          <StepPlayer count={steps.length} value={cur} onChange={setK} />
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-slate-500">Step {cur + 1}:</span>
            <span className="font-mono font-medium text-slate-900 dark:text-slate-100">{step.action}</span>
            {step.stack && <><span className="ml-3 text-slate-500">stack</span><Pill>{step.stack.join(" ")}</Pill></>}
            <span className="ml-3 text-slate-500">input</span><Pill tone="brand">{step.input}</Pill>
          </div>
          <div className="grid gap-5 [&>*]:min-w-0 2xl:grid-cols-[1.25fr_1fr]">
            <Card title="Parse tree" subtitle="orange: the node of this step · dashed: not expanded yet · blue: terminals">
              <TreeView root={step.tree} activePath={step.active} showAttrs={false} minHeight={320} />
            </Card>
            <Card title={method === "ll1" ? "Stack · Input · Action" : "Calls and actions"} subtitle="click a line to jump to it">
              <Trace lines={lines} kinds={steps.map((s) => s.kind)} current={cur} onPick={setK} maxHeight={460} />
            </Card>
          </div>
          {data?.ll1 && (
            <Card title="LL(1) table used by the parser" subtitle="the outlined cell is the entry used in this step">
              <LL1Table table={data.ll1} hit={step.hit} />
            </Card>
          )}
        </div>
      )}

      {cmp.data && cmp.data.length > 0 && (
        <Card title="Compare the three methods" subtitle="same grammar (transformed when needed) and the same input">
          <Table head={["Method", "Result", "Steps", "Note"]} rows={cmp.data.map((r) => [
            <b>{r.method}</b>,
            <Pill tone={r.result === "accepted" ? "green" : r.result === "rejected" ? "red" : "amber"}>{r.result}</Pill>,
            r.steps ?? "–", <span className="text-xs text-slate-500">{r.why}</span>])} />
          <p className="mt-3 text-xs text-slate-500">Backtracking needs no table but may try (and undo) many alternatives; the predictive parsers never back up because one lookahead symbol decides.</p>
        </Card>
      )}
      {data?.grammar && data.refusal && useFixed && data.refusal.suggestion_ok && (
        <Card title="Grammar used"><Code>{data.grammar.text}</Code></Card>
      )}
      </Workspace>
    </>
  );
}
