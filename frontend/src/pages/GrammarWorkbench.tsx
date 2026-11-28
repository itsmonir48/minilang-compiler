import { useState } from "react";
import { GrammarInput } from "../components/GrammarInput";
import { LL1Table } from "../components/LL1Table";
import { TreeView } from "../components/TreeView";
import { Alert, Card, Code, ErrorBox, Label, Loading, PageHeader, Panel, Pill, Segmented, StatStrip, Table, Tabs, TextInput } from "../components/ui";
import { Workspace } from "../components/Workspace";
import { api, isError, type Analysis } from "../lib/api";
import { SAMPLE_INPUT } from "../lib/grammars";
import { useDebounced, useRequest, useStored } from "../lib/hooks";

const EXPR = "E -> E + T | T\nT -> T * F | F\nF -> ( E ) | id\n";
type Tab = "derive" | "language" | "leftrec" | "factor" | "sets" | "ll1";

const set = (xs: string[]) => (xs.length ? `{ ${xs.join(", ")} }` : "∅");

function Derivations({ text, name }: { text: string; name: string | null }) {
  const [inputs, setInputs] = useStored<Record<string, string>>("gw:inputs", {});
  const key = name ?? "custom";
  const input = inputs[key] ?? SAMPLE_INPUT[key] ?? "";
  const di = useDebounced(input, 300);
  const { data, loading } = useRequest(() => api.derive(text, di), [text, di]);
  return (
    <div className="space-y-5">
      <Card><TextInput label="String to derive" hint="terminals may be written without blanks" value={input}
        onChange={(v) => setInputs({ ...inputs, [key]: v })} placeholder="e.g. id+id*id" /></Card>
      {!data || loading ? <Loading label="Searching derivations…" /> : isError(data) ? <ErrorBox error={data.error} source={di} /> : (<>
        {data.count === 0
          ? <Alert tone={data.complete ? "warning" : "info"} title={`"${data.tokens.join(" ") || "ε"}" is not in L(G)${data.complete ? "" : " (the search stopped early)"}.`} />
          : data.count === 1 && data.complete
            ? <Alert tone="success" title="Exactly one parse tree: this string is unambiguous in this grammar." />
            : <Alert tone="error" title={`${data.count_text[0].toUpperCase()}${data.count_text.slice(1)} parse trees: the grammar is ambiguous.`}>One string, more than one tree.</Alert>}
        <div className={`grid gap-5 ${data.trees.length > 1 ? "xl:grid-cols-2" : ""}`}>
          {data.trees.map((t, i) => (
            <Card key={i} title={`Parse tree ${i + 1}`}>
              <TreeView root={t.tree} showAttrs={false} />
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                {(["leftmost", "rightmost"] as const).map((o) => (
                  <div key={o}><Label>{o === "leftmost" ? "Leftmost derivation" : "Rightmost derivation"}</Label>
                    <Code className="text-[12px] leading-5">{t[o].map((f, j) => (j === 0 ? "    " : o === "leftmost" ? "⇒lm " : "⇒rm ") + f).join("\n")}</Code></div>
                ))}
              </div>
            </Card>
          ))}
        </div>
        <p className="text-xs text-slate-500">Each leftmost derivation gives one parse tree, so two leftmost derivations of one string prove the grammar ambiguous. The search explored {data.explored} sentential forms.</p>
      </>)}
    </div>
  );
}

function Language({ text }: { text: string }) {
  const [n, setN] = useState(4);
  const { data } = useRequest(() => api.language(text, n), [text, n]);
  return (
    <Card title="Strings of L(G)" subtitle="the short strings help to describe the language in words">
      <div className="space-y-4">
        <div className="max-w-sm"><Label hint={`${n} terminals`}>Longest string</Label>
          <input type="range" min={0} max={8} value={n} onChange={(e) => setN(Number(e.target.value))} className="w-full accent-brand-600" /></div>
        {!data ? <Loading /> : isError(data) ? <ErrorBox error={data.error} /> : (<>
          <p className="text-sm text-slate-600 dark:text-slate-400"><b>{data.strings.length}</b> strings with at most {n} terminals{data.complete ? "" : " (search stopped early; the list may be incomplete)"}.</p>
          <div className="flex max-h-80 flex-wrap gap-1.5 overflow-auto">{data.strings.map((s) => <Pill key={s}>{s}</Pill>)}</div>
        </>)}
      </div>
    </Card>
  );
}

function LeftRecursion({ a }: { a: Analysis }) {
  const [mode, setMode] = useState<"general" | "immediate">("general");
  const r = a.left_recursion[mode];
  const rec = Object.entries(a.left_recursive);
  return (
    <div className="space-y-5">
      {rec.length
        ? <Alert tone="warning" title="Left-recursive nonterminals">{rec.map(([k, c]) => `${k} (${[c[0], ...c.slice(1).map((x) => `${x} …`)].join(" ⇒ ")})`).join(", ")}</Alert>
        : <Alert tone="success" title="No left recursion (immediate or indirect)." />}
      <Segmented value={mode} onChange={setMode} options={[{ id: "general", label: "Algorithm 4.19 (general)" }, { id: "immediate", label: "Immediate only" }]} />
      <div className="grid gap-5 [&>*]:min-w-0 2xl:grid-cols-2">
        <Card title="Steps"><Code className="text-[12px] leading-5">{r.steps.join("\n")}</Code></Card>
        <Card title="Result"><Code>{r.grammar}</Code>
          {r.still.length > 0 && <div className="mt-3"><Alert tone="error">Still left-recursive: {r.still.join(", ")}. Immediate removal does not handle indirect recursion; use Algorithm 4.19.</Alert></div>}
        </Card>
      </div>
    </div>
  );
}

function Factoring({ a }: { a: Analysis }) {
  const f = a.left_factor;
  return (
    <div className="space-y-5">
      <div className="grid gap-5 [&>*]:min-w-0 2xl:grid-cols-2">
        <Card title="Steps (Algorithm 4.21)"><Code className="text-[12px] leading-5">{f.steps.join("\n")}</Code></Card>
        <Card title="Result"><Code>{f.grammar}</Code></Card>
      </div>
      {f.changed && (f.ll1
        ? <Alert tone="success" title="After left factoring the grammar is LL(1)." />
        : <Alert tone="warning" title={`Still not LL(1): ${f.conflicts.join(", ")}`}>Left factoring removes common prefixes, not ambiguity (dangling-else stays ambiguous).</Alert>)}
    </div>
  );
}

function Sets({ a }: { a: Analysis }) {
  const [show, setShow] = useState(false);
  const nts = a.grammar.nonterminals;
  return (
    <div className="space-y-5">
      <Table mono head={["Nonterminal", "FIRST", "FOLLOW", "Nullable"]}
        rows={nts.map((n) => [<b>{n}</b>, set(a.first[n]), set(a.follow[n]), a.nullable[n] ? "yes" : ""])} />
      <p className="text-xs text-slate-500">FOLLOW rules (4.4.2): $ ∈ FOLLOW(start); for A → αBβ, FIRST(β) − {"{ε}"} ⊆ FOLLOW(B); if β ⇒* ε, FOLLOW(A) ⊆ FOLLOW(B).</p>
      <button onClick={() => setShow(!show)} className="text-sm font-medium text-brand-600 hover:underline dark:text-brand-400">
        {show ? "Hide" : "Show"} how the sets grow (FIRST: {a.first_passes.length} passes, FOLLOW: {a.follow_passes.length})
      </button>
      {show && (
        <div className="grid gap-5 [&>*]:min-w-0 2xl:grid-cols-2">
          {([["FIRST", a.first_passes], ["FOLLOW", a.follow_passes]] as const).map(([t, ps]) => (
            <Card key={t} title={t} subtitle="the last pass changes nothing">
              <Table mono head={["Pass", ...nts]} rows={ps.map((p, i) => [i + 1, ...nts.map((n) => set(p[n]))])} />
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function LL1({ a }: { a: Analysis }) {
  const c = a.ll1.conflicts;
  return (
    <div className="space-y-5">
      <LL1Table table={a.ll1} />
      {c.length === 0
        ? <Alert tone="success" title="No multiply-defined entries: the grammar is LL(1)." />
        : <Alert tone="error" title={`${c.length} multiply-defined entr${c.length === 1 ? "y" : "ies"} (red): not LL(1).`}>
          <ul className="mt-1 space-y-0.5 font-mono text-xs">{c.map((x) => <li key={x.nonterminal + x.terminal}>M[{x.nonterminal}, {x.terminal}] = {x.productions.join("  |  ")}</li>)}</ul>
          {Object.keys(a.left_recursive).length > 0 && <div className="mt-1 text-xs">A left-recursive grammar is never LL(1); see the Left recursion tab.</div>}
        </Alert>}
      <p className="text-xs text-slate-500">Algorithm 4.31: A → α goes into M[A, a] for each a in FIRST(α); if ε ∈ FIRST(α), also into M[A, b] for each b in FOLLOW(A).</p>
    </div>
  );
}

export default function GrammarWorkbench() {
  const [name, setName] = useStored<string | null>("gw:name", "expr");
  const [text, setText] = useStored("gw:text", EXPR);
  const [tab, setTab] = useStored<Tab>("gw:tab", "derive");
  const dt = useDebounced(text, 350);
  const { data } = useRequest(() => api.analyze(dt), [dt]);
  const a = data && !isError(data) ? data : null;

  return (
    <>
      <PageHeader eyebrow="Syntax analysis" title="Grammar Workbench"
        description="Load a textbook grammar or write your own, then analyse it: derivations and ambiguity, the language L(G), left recursion, left factoring, FIRST/FOLLOW and the LL(1) table."
        chips={["4.2 Derivations and ambiguity", "4.3 Writing a grammar", "4.4 FIRST, FOLLOW, LL(1)"]} />
      <Workspace id="workbench" side={<>
        <Card><GrammarInput name={name} text={text} onPick={(n, t) => { setName(n); setText(t); }}
          onChange={(t) => { setText(t); setName(null); }} /></Card>
        {a && (
          <Card title="Productions" subtitle="numbered as in the tables" padded={false}>
            <ol className="divide-y divide-slate-100 font-mono text-[13px] dark:divide-slate-800">
              {a.grammar.productions.map((p, i) => (
                <li key={i} className="flex gap-4 px-5 py-1.5"><span className="w-5 text-right text-slate-400">{i}</span><span className="text-slate-800 dark:text-slate-200">{p}</span></li>
              ))}
            </ol>
          </Card>
        )}
      </>}>
        {data && isError(data) ? <ErrorBox error={data.error} source={dt} /> : !a ? <Loading lines={6} /> : (<>
          <Card>
            <StatStrip items={[
              { label: "Start", value: <span className="font-mono">{a.grammar.start}</span> },
              { label: "Nonterminals", value: a.grammar.nonterminals.length },
              { label: "Terminals", value: a.grammar.terminals.length },
              { label: "Productions", value: a.grammar.productions.length },
              { label: "Left rec.", value: Object.keys(a.left_recursive).length ? "yes" : "no", tone: Object.keys(a.left_recursive).length ? "bad" : "good" },
              { label: "LL(1)", value: a.ll1.conflicts.length ? "no" : "yes", tone: a.ll1.conflicts.length ? "bad" : "good" }]} />
          </Card>
          <div>
            <Tabs<Tab> value={tab} onChange={setTab} tabs={[
              { id: "derive", label: "Ambiguity" }, { id: "language", label: "L(G)" },
              { id: "leftrec", label: "Left recursion" }, { id: "factor", label: "Left factoring" },
              { id: "sets", label: "FIRST / FOLLOW" }, { id: "ll1", label: "LL(1)" }]} />
            <Panel id={tab}>
              {tab === "derive" && <Derivations text={dt} name={name} />}
              {tab === "language" && <Language text={dt} />}
              {tab === "leftrec" && <LeftRecursion a={a} />}
              {tab === "factor" && <Factoring a={a} />}
              {tab === "sets" && <Sets a={a} />}
              {tab === "ll1" && <LL1 a={a} />}
            </Panel>
          </div>
        </>)}
      </Workspace>
    </>
  );
}
