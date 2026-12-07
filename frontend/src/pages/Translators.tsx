import { useState } from "react";
import { StepPlayer } from "../components/StepPlayer";
import { Trace } from "../components/Trace";
import { TreeView } from "../components/TreeView";
import { Alert, Card, Code, ErrorBox, Label, Loading, Metric, PageHeader, Panel, Presets, Segmented, Table, Tabs, TextInput } from "../components/ui";
import { api, isError, type CheckResult } from "../lib/api";
import { useDebounced, useRequest, useStored } from "../lib/hooks";

const NOTATIONS = { infix: "9-5+2", postfix: "95-2+", prefix: "+-952" } as const;
type Notation = keyof typeof NOTATIONS;
const PRESETS: Record<Notation, string[]> = {
  infix: ["9-5+2", "a+b*c", "(a+b)*c", "-(2+3)*4", "7/-2", "a-(b-c)"],
  postfix: ["95-2+", "952+-", "12 3 + 4 *", "ab~*"],
  prefix: ["+-952", "* + 12 3 4", "-a~b"],
};

function Scheme({ lines, title = "Translation scheme" }: { lines: string[]; title?: string }) {
  return (
    <details className="group rounded-lg border border-slate-200 dark:border-slate-800">
      <summary className="cursor-pointer select-none px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-300">{title}</summary>
      <div className="border-t border-slate-100 p-3 dark:border-slate-800"><Code className="border-0 text-[12px]">{lines.join("\n")}</Code></div>
    </details>
  );
}

function Notations() {
  const [notation, setNotation] = useStored<Notation>("tr:notation", "infix");
  const [texts, setTexts] = useStored<Record<string, string>>("tr:texts", { ...NOTATIONS });
  const [attrs, setAttrs] = useState(true);
  const [k, setK] = useState<number | null>(null);
  const text = texts[notation] ?? NOTATIONS[notation];
  const setText = (v: string) => { setTexts({ ...texts, [notation]: v }); setK(null); };
  const dt = useDebounced(text, 250);
  const { data } = useRequest(() => api.translate(dt, notation), [dt, notation]);

  return (
    <div className="space-y-5">
      <Card>
        <div className="grid gap-5 lg:grid-cols-[1fr_1.2fr]">
          <div className="space-y-4">
            <Segmented fill label="Input notation" value={notation} onChange={(n) => { setNotation(n); setK(null); }}
              options={[{ id: "infix", label: "Infix" }, { id: "postfix", label: "Postfix" }, { id: "prefix", label: "Prefix" }]} />
            <TextInput label="Expression" value={text} onChange={setText} placeholder="type an expression" />
            <Presets items={PRESETS[notation].map((v) => ({ label: v, value: v }))} onPick={setText} />
            <p className="text-xs leading-relaxed text-slate-500">Operators <code>+ - * /</code>, identifiers and numbers. In postfix and prefix, unary minus is written <code>~</code>. Without blanks, postfix and prefix are read one character per token (<code>95-2+</code>); with blanks, <code>12 3 +</code> works.</p>
          </div>
          <div className="space-y-3">
            {!data ? <Loading /> : isError(data) ? <ErrorBox error={data.error} source={dt} /> : (<>
              <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800">
                {([["Infix", data.infix], ["Postfix", data.postfix], ["Prefix", data.prefix],
                  ["Value", data.value ?? `– (${data.value_note})`]] as const).map(([k2, v]) => (
                  <div key={k2} className="grid grid-cols-[90px_1fr] border-b border-slate-100 last:border-0 dark:border-slate-800">
                    <div className="bg-slate-50 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:bg-slate-900">{k2}</div>
                    <div className="px-3 py-2 font-mono text-[14px] text-slate-900 dark:text-slate-100">{v}</div>
                  </div>
                ))}
              </div>
              <Scheme lines={data.scheme} />
            </>)}
          </div>
        </div>
      </Card>

      {data && !isError(data) && (<>
        <Card title="Annotated parse tree"
          subtitle={notation === "infix" ? "Grammar of 2.5 with * / ( ) and unary signs; each node carries post, pre and val"
            : notation === "postfix" ? "Grammar E → E E op | E ~ | id | num; attributes in, pre and val"
              : "Grammar E → op E E | ~ E | id | num; attributes in, post and val"}
          actions={<label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <input type="checkbox" checked={attrs} onChange={(e) => setAttrs(e.target.checked)} className="accent-brand-600" />attributes</label>}>
          <TreeView root={data.tree} showAttrs={attrs} />
        </Card>
        {data.trace.length > 0 && (() => {
          const cur = k ?? data.trace.length - 1;
          return (
            <Card title="The 2.5 translator, step by step" subtitle="expr(), term() and factor() call each other; the print actions write the postfix output one symbol at a time">
              <div className="space-y-4">
                <StepPlayer count={data.trace.length} value={cur} onChange={setK} />
                <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
                  <Trace lines={data.trace.map((s) => "  ".repeat(s.depth) + s.action)} current={cur} onPick={setK}
                    kinds={data.trace.map((s) => s.action.startsWith("print") ? "print" : s.action.startsWith("match") ? "match" : "")} />
                  <div>
                    <Label>Output so far</Label>
                    <div className="min-h-14 rounded-lg border border-brand-200 bg-brand-50 px-4 py-3 font-mono text-xl font-semibold tracking-wide text-brand-800 dark:border-brand-800 dark:bg-brand-900/40 dark:text-brand-200">
                      {data.trace[cur].output || <span className="text-brand-300">(nothing yet)</span>}
                    </div>
                    <p className="mt-3 text-sm text-slate-500">Current action: <code className="font-mono text-slate-800 dark:text-slate-200">{data.trace[cur].action}</code></p>
                  </div>
                </div>
              </div>
            </Card>
          );
        })()}
      </>)}
    </div>
  );
}

function Roman() {
  const [roman, setRoman] = useStored("tr:roman", "MCMXCIV");
  const [num, setNum] = useStored("tr:int", "2026");
  const dr = useDebounced(roman, 250), dn = useDebounced(num, 250);
  const r1 = useRequest(() => api.roman(dr), [dr]);
  const r2 = useRequest(() => api.roman(dn), [dn]);
  const side = (title: string, value: string, set: (v: string) => void, d: typeof r1.data, src: string, presets: string[], placeholder: string) => (
    <Card title={title}>
      <div className="space-y-4">
        <TextInput label={title.split(" → ")[0]} value={value} onChange={set} placeholder={placeholder} />
        <Presets items={presets.map((v) => ({ label: v, value: v }))} onPick={set} />
        {!d ? <Loading /> : isError(d) ? <ErrorBox error={d.error} source={src} /> : (<>
          <div className="rounded-lg bg-emerald-50 px-4 py-3 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200">
            <span className="font-mono">{src.trim().toUpperCase()}</span> = <span className="font-mono text-lg font-bold">{d.result}</span>
          </div>
          <TreeView root={d.tree} alignLeaves={false} />
          <Scheme lines={d.scheme} title="Grammar with semantic rules" />
        </>)}
      </div>
    </Card>
  );
  return (
    <div className="grid gap-5 [&>*]:min-w-0 xl:grid-cols-2">
      {side("Roman → integer", roman, setRoman, r1.data, dr, ["XIV", "XLIX", "MCMXCIV", "IIII"], "e.g. MCMXCIV")}
      {side("Integer → Roman", num, setNum, r2.data, dn, ["4", "1994", "2026", "3999"], "1 to 3999")}
    </div>
  );
}

function Div3() {
  const [bits, setBits] = useStored("tr:div3", "110011");
  const [len, setLen] = useState(6);
  const [only, setOnly] = useState(true);
  const db = useDebounced(bits, 250);
  const { data } = useRequest(() => api.check("div3", db, len), [db, len]);
  if (!data || isError(data)) return <Loading />;
  const d = data as CheckResult;
  const rows = d.rows ?? [];
  const members = rows.filter((r) => r.member);
  const missed = rows.filter((r) => r.divisible && !r.member);
  const noLead = missed.filter((r) => r.string[0] === "1");
  return (
    <div className="space-y-5">
      <Code>{d.grammar}</Code>
      <div className="grid gap-5 [&>*]:min-w-0 xl:grid-cols-2">
        <Card title="Check one string">
          <div className="space-y-4">
            <TextInput label="Binary string" value={bits} onChange={setBits} placeholder="e.g. 1001" />
            <Presets items={["11", "1001", "110011", "10101"].map((v) => ({ label: v, value: v }))} onPick={setBits} />
            {d.tree ? <>
              <Alert tone="success" title={`${db} is in L(G); value ${d.value} = 3 × ${(d.value ?? 0) / 3}`} />
              <TreeView root={d.tree} />
            </> : <Alert tone="warning" title={`${db || "ε"} is not in L(G).`}>
              {d.value !== null && d.value !== undefined && <>Its value {d.value} is {d.value % 3 === 0 ? "" : "not "}divisible by 3.</>}
            </Alert>}
          </div>
        </Card>
        <Card title="Why every string of L(G) is divisible by 3" subtitle="induction on the parse tree">
          <div className="space-y-4 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            <p><code>11</code> = 3 and <code>1001</code> = 9; <code>num 0</code> doubles the value; <code>num₁ num₂</code> has value num₁ · 2^|num₂| + num₂. Each rule keeps "multiple of 3", so every node of the tree is a multiple of 3, which is what the <code>val mod 3</code> attribute shows.</p>
            <div>
              <Label hint={`length 1 to ${len}`}>Check every binary string</Label>
              <input type="range" min={1} max={10} value={len} onChange={(e) => setLen(Number(e.target.value))} className="w-full accent-brand-600" />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <Metric label="Strings" value={rows.length} />
              <Metric label="In L(G)" value={members.length} />
              <Metric label="In L(G), not ÷3" value={members.filter((r) => !r.divisible).length} tone="good" />
            </div>
            <p>Divisible by 3 but not in L(G): {missed.length} strings, so the grammar does not generate every multiple of 3. {missed.length - noLead.length} of them start with 0 (no string of L(G) does); the others: {noLead.slice(0, 6).map((r) => `${r.string} (${r.value})`).join(", ") || "none at this length"}.</p>
            <label className="flex items-center gap-2"><input type="checkbox" checked={only} onChange={(e) => setOnly(e.target.checked)} className="accent-brand-600" />Show only strings in L(G)</label>
            <div className="max-h-72 overflow-auto">
              <Table mono head={["String", "Value", "In L(G)", "Divisible by 3"]}
                rows={(only ? members : rows).map((r) => [r.string, r.value, r.member ? "yes" : "no", r.divisible ? "yes" : "no"])} />
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}

function OneTree({ grammar, presets, label }: { grammar: "brackets"; presets: string[]; label: string }) {
  const [text, setText] = useStored(`tr:${grammar}`, presets[0]);
  const dt = useDebounced(text, 250);
  const { data } = useRequest(() => api.check(grammar, dt), [dt]);
  return (
    <Card>
      <div className="space-y-4">
        {data && !isError(data) && <Code>{data.grammar}</Code>}
        <TextInput label={label} value={text} onChange={setText} />
        <Presets items={presets.map((v) => ({ label: v, value: v }))} onPick={setText} />
        {!data ? <Loading /> : isError(data) ? <ErrorBox error={data.error} source={dt} /> : data.tree && <>
          <Alert tone="success" title={`Balanced. Deepest nesting: ${data.tree.attrs.depth}`}>S.depth = max(S₁.depth + 1, S₂.depth)</Alert>
          <TreeView root={data.tree} />
        </>}
      </div>
    </Card>
  );
}

function Lists() {
  const [text, setText] = useStored("tr:list", "a, b, c");
  const dt = useDebounced(text, 250);
  const left = useRequest(() => api.check("left", dt), [dt]);
  const right = useRequest(() => api.check("right", dt), [dt]);
  return (
    <div className="space-y-5">
      <Card>
        <div className="space-y-3">
          <TextInput label="Identifiers separated by commas" value={text} onChange={setText} />
          <p className="text-sm text-slate-500">Both grammars generate the same strings, but the trees lean opposite ways: the left-recursive one groups (a, b), c and the right-recursive one groups a, (b, c), just like left- and right-associative operators.</p>
        </div>
      </Card>
      <div className="grid gap-5 [&>*]:min-w-0 xl:grid-cols-2">
        {[left.data, right.data].map((d, i) => (
          <Card key={i} title={i === 0 ? "Left-associative" : "Right-associative"} subtitle={d && !isError(d) ? d.grammar : ""}>
            {!d ? <Loading /> : isError(d) ? <ErrorBox error={d.error} source={dt} /> : d.tree && <TreeView root={d.tree} showAttrs={false} />}
          </Card>
        ))}
      </div>
    </div>
  );
}

function Checkers() {
  const [which, setWhich] = useStored<"div3" | "brackets" | "lists">("tr:checker", "div3");
  return (
    <div className="space-y-5">
      <Segmented value={which} onChange={setWhich} options={[
        { id: "div3", label: "Binary numbers divisible by 3" }, { id: "brackets", label: "Balanced brackets" },
        { id: "lists", label: "Left- vs right-associative lists" }]} />
      {which === "div3" ? <Div3 /> : which === "brackets"
        ? <OneTree grammar="brackets" presets={["([]){()}", "(()", "([)]", "{[()()]}"]} label="Brackets" />
        : <Lists />}
    </div>
  );
}

export default function Translators() {
  const [tab, setTab] = useStored<"notations" | "roman" | "checkers">("tr:tab", "notations");
  return (
    <>
      <PageHeader eyebrow="Syntax-directed translation" title="Syntax-Directed Translators"
        description="Translate between infix, postfix and prefix with annotated parse trees, step through the 2.5 translator, and try small grammars such as binary numbers divisible by 3."
        chips={["2.2 Syntax definition", "2.3 Translation schemes", "2.5 Infix → postfix"]} />
      <Tabs value={tab} onChange={setTab} tabs={[
        { id: "notations", label: "Infix · postfix · prefix" }, { id: "roman", label: "Roman numerals" },
        { id: "checkers", label: "Grammar checkers" }]} />
      <Panel id={tab}>{tab === "notations" ? <Notations /> : tab === "roman" ? <Roman /> : <Checkers />}</Panel>
    </>
  );
}
