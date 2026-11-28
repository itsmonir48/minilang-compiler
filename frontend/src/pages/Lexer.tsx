import { useMemo, useState } from "react";
import { CodeEditor } from "../components/CodeEditor";
import { Graphviz } from "../components/Graphviz";
import { StepPlayer } from "../components/StepPlayer";
import { Alert, Card, ErrorBox, Label, Loading, Metric, PageHeader, Pill, Presets, Table, Tabs, cx, inputClass } from "../components/ui";
import { api, type ApiError, type BufferSnap, type Diagram, type Token } from "../lib/api";
import { useDarkMode, useDebounced, useRequest, useStored } from "../lib/hooks";

const DEFAULT = `// Factorial of 5 with a while loop.
int n; int fact;
n = 5; fact = 1;
while (n > 1) {
    fact = fact * n;
    n = n - 1;
}
if (fact >= 100 && !(n == 0)) print(fact); else print(0);
`;

/** Source with every token coloured by kind, errors underlined and one token outlined. */
function HighlightedSource({ source, tokens, errors, selected }: {
  source: string; tokens: Token[]; errors: ApiError[]; selected?: number;
}) {
  const lines = source.split("\n");
  const starts: number[] = [];
  let acc = 0;
  for (const l of lines) { starts.push(acc); acc += l.length + 1; }
  const cls: string[][] = Array.from(source, () => []);
  const covered = new Array(source.length).fill(false);
  const mark = (line: number, col: number, len: number, c: string) => {
    if (line < 1 || line > starts.length) return;
    const b = starts[line - 1] + col - 1;
    for (let i = b; i < Math.min(b + Math.max(len, 1), source.length); i++) { cls[i].push(c); covered[i] = true; }
  };
  tokens.forEach((t, i) => {
    if (t.kind === "eof") return;
    mark(t.line, t.col, t.lexeme.length, `tk-${t.kind}`);
    if (i === selected) mark(t.line, t.col, t.lexeme.length, "tk-selected");
  });
  for (const e of errors) {
    const m = e.message.match(/malformed number '([^']*)'/);
    mark(e.line, e.col, m ? m[1].length : 1, "tk-error");
  }
  for (let i = 0; i < source.length; i++) if (!covered[i] && !/\s/.test(source[i])) cls[i].push("tk-comment");

  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-slate-50 py-3 font-mono text-[13.5px] leading-6 dark:border-slate-800 dark:bg-slate-950">
      {lines.map((line, li) => {
        const runs: { c: string; t: string }[] = [];
        for (let j = 0; j < line.length; j++) {
          const c = cls[starts[li] + j].join(" ");
          if (runs.length && runs[runs.length - 1].c === c) runs[runs.length - 1].t += line[j];
          else runs.push({ c, t: line[j] });
        }
        return (
          <div key={li} className="flex whitespace-pre px-3">
            <span className="mr-4 w-6 shrink-0 select-none text-right text-slate-300 dark:text-slate-600">{li + 1}</span>
            <span>{runs.map((r, k) => <span key={k} className={r.c}>{r.t}</span>)}{line === "" && " "}</span>
          </div>
        );
      })}
    </div>
  );
}

const LEGEND = ["keyword", "identifier", "number", "operator", "punctuation", "comment", "error"];

/** Graphviz DOT for a transition diagram, with the states and edges of `path` highlighted. */
function diagramDot(d: Diagram, path: string[], dark: boolean) {
  const visited = new Set(path);
  const walked = new Set(path.slice(1).map((s, i) => `${path[i]}>${s}`));
  const fg = dark ? "#cbd5e1" : "#334155";
  const line = dark ? "#475569" : "#94a3b8";
  const out = [
    "digraph G { rankdir=LR; bgcolor=transparent; forcelabels=true; nodesep=0.35;",
    `node [fontname="Helvetica", fontsize=11, style=filled, fillcolor="${dark ? "#0f172a" : "white"}", color="${line}", fontcolor="${fg}"];`,
    `edge [fontname="Helvetica", fontsize=10, color="${line}", fontcolor="${dark ? "#94a3b8" : "#64748b"}"];`,
    `start [shape=point, width=0.1, color="${fg}"];`,
  ];
  for (const s of d.states) {
    const shape = ["accept", "retract"].includes(s.kind) ? "doublecircle" : "circle";
    const a = [`label="${s.label}"`, `shape=${shape}`, "fixedsize=true", "width=0.55"];
    if (s.action) a.push(`xlabel="${s.action}"`);
    if (s.kind === "error") a.push(`color="#dc2626"`, `fontcolor="#dc2626"`);
    if (visited.has(s.id)) a.push(`fillcolor="${dark ? "#7c2d12" : "#ffedd5"}"`, `color="#ea580c"`, "penwidth=2.2");
    out.push(`"${s.id}" [${a.join(", ")}];`);
    if (s.kind === "start") out.push(`start -> "${s.id}";`);
  }
  for (const e of d.edges) {
    const a = [`label="${e.label}"`];
    if (walked.has(`${e.from}>${e.to}`)) a.push(`color="#ea580c"`, `fontcolor="#ea580c"`, "penwidth=2.5");
    out.push(`"${e.from}" -> "${e.to}" [${a.join(", ")}];`);
  }
  out.push("}");
  return out.join("\n");
}

const showChar = (c: string) => ({ " ": "␣", "\n": "↵", "\t": "⇥", "\r": "␍" } as Record<string, string>)[c] ?? c;

/** The buffer pair: half 0 above half 1, each ending in its eof sentinel, with lb and fwd. */
function BufferPair({ b }: { b: BufferSnap }) {
  const lex = new Set(b.lexeme);
  const half = (first: number, h: number) => (
    <div>
      <div className="mb-1 text-xs font-medium text-slate-500">half {h} · chunk {b.half_chunk[h]}</div>
      <div className="flex">
        {Array.from({ length: b.n + 1 }, (_, k) => first + k).map((i) => {
          const sentinel = i === b.n || i === 2 * b.n + 1;
          const marks = [["lb", b.lexeme_begin], ["fwd", b.forward]].filter(([, at]) => at === i).map(([m]) => m);
          return (
            <div key={i} className="flex w-8 shrink-0 flex-col items-center">
              <div className={cx("flex h-8 w-full items-center justify-center border-y border-r border-slate-300 font-mono text-[13px] first:border-l dark:border-slate-700",
                sentinel ? "bg-slate-800 text-[10px] font-semibold text-white dark:bg-slate-200 dark:text-slate-900"
                  : !b.valid[i] ? "bg-slate-100 text-slate-300 dark:bg-slate-900 dark:text-slate-700"
                    : lex.has(i) ? "bg-amber-100 font-bold text-slate-900 dark:bg-amber-800/60 dark:text-amber-100"
                      : "bg-white text-slate-800 dark:bg-slate-950 dark:text-slate-200")}>
                {sentinel ? "eof" : b.valid[i] ? showChar(b.buf[i]) : "·"}
              </div>
              <div className="text-[10px] text-slate-400">{i}</div>
              <div className="h-4 text-[10.5px] font-bold text-orange-600 dark:text-orange-400">{marks.length ? `↑${marks.join("/")}` : ""}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
  return <div className="space-y-3 overflow-x-auto pb-1">{half(0, 0)}{half(b.n + 1, 1)}</div>;
}

type Tab = "steps" | "tokens" | "names" | "errors" | "diagrams";

export default function Lexer() {
  const dark = useDarkMode();
  const [source, setSource] = useStored("lexer:src", DEFAULT);
  const [n, setN] = useStored("lexer:n", 16);
  const [tab, setTab] = useState<Tab>("steps");
  const [k, setK] = useState(0);
  const examples = useRequest(api.examples, []);
  const diagrams = useRequest(api.diagrams, []);
  const src = useDebounced(source, 250);
  const nn = useDebounced(n, 250);
  const { data } = useRequest(() => api.lex(src, Math.min(Math.max(nn || 1, 1), 8192)), [src, nn]);

  const tokens = useMemo(() => data?.steps.map((s) => s.token) ?? [], [data]);
  const real = useMemo(() => data?.steps.map((s, i) => [s, i] as const).filter(([s]) => s.token.kind !== "eof") ?? [], [data]);
  const cur = Math.min(k, Math.max(real.length - 1, 0));
  const [step, stepIndex] = real[cur] ?? [undefined, -1];

  return (
    <>
      <PageHeader eyebrow="Lexical analysis" title="Lexical Analyzer"
        description="Write MiniLang code and watch it become tokens: attributes, the name table, lexical errors, the transition-diagram path of each token and the buffer pair."
        chips={["3.1 Tokens and attributes", "3.2 Buffer pairs and sentinels", "3.4 Transition diagrams"]} />

      <div className="grid gap-6 [&>*]:min-w-0 xl:grid-cols-2">
        <Card title="Source code" subtitle="Type freely, or load an example to start from.">
          <div className="space-y-4">
            {examples.data && <Presets items={examples.data.map((e) => ({ label: e.name, value: e.source }))}
              onPick={(v) => { setSource(v); setK(0); }} />}
            <CodeEditor value={source} onChange={(v) => { setSource(v); setK(0); }} height="300px" />
            <label className="block max-w-xs">
              <Label hint="each half holds N characters">Buffer half size N</Label>
              <input type="number" min={1} max={8192} value={n} className={inputClass}
                onChange={(e) => setN(Number(e.target.value))} />
            </label>
          </div>
        </Card>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Metric label="Tokens" value={data ? tokens.length - 1 : "–"} />
            <Metric label="Names" value={data?.names.length ?? "–"} />
            <Metric label="Errors" value={data?.errors.length ?? "–"} tone={data && data.errors.length ? "bad" : "default"} />
            <Metric label="Half reloads" value={data?.reloads ?? "–"} />
          </div>
          <Card title="Tokens in the source" padded>
            {data ? <HighlightedSource source={src} tokens={tokens} errors={data.errors} /> : <Loading />}
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
              {LEGEND.map((l) => <span key={l} className={`tk-${l}`}>{l}</span>)}
            </div>
          </Card>
        </div>
      </div>

      <div className="mt-8">
        <Tabs<Tab> value={tab} onChange={setTab} tabs={[
          { id: "steps", label: "Step through" }, { id: "tokens", label: "Token table" },
          { id: "names", label: "Name table" }, { id: "errors", label: `Errors${data?.errors.length ? ` (${data.errors.length})` : ""}` },
          { id: "diagrams", label: "Transition diagrams" },
        ]} />

        {tab === "steps" && (real.length === 0 ? <Alert tone="info">No tokens yet. Type some code above.</Alert> : step && (
          <div className="space-y-5">
            <StepPlayer count={real.length} value={cur} onChange={setK} label="Token" />
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-slate-500">Lexeme</span><Pill tone="amber">{step.token.lexeme}</Pill>
              <span className="text-slate-500">→ token</span><Pill tone="brand">{step.token.type}</Pill>
              <span className="text-slate-500">attribute</span><Pill>{step.token.attribute}</Pill>
              <span className="text-slate-500">at line {step.token.line}, column {step.token.col}</span>
            </div>
            <div className="grid gap-5 [&>*]:min-w-0 xl:grid-cols-2">
              <Card title="Source" subtitle="the current token is outlined">
                <HighlightedSource source={src} tokens={tokens} errors={data!.errors} selected={stepIndex} />
              </Card>
              <Card title={step.diagram && diagrams.data ? diagrams.data[step.diagram].title : "Single-character token"}
                subtitle={step.diagram ? <>State path: {step.path.map((s, i) => <span key={i}>{i > 0 && " → "}<code className="font-mono">{s.replace(/^r/, "")}</code></span>)}</> : "recognized directly, no lookahead needed"}>
                {step.diagram && diagrams.data
                  ? <Graphviz dot={diagramDot(diagrams.data[step.diagram], step.path, dark)} />
                  : <div className="py-8 text-center text-sm text-slate-400">There is no diagram to walk for this token.</div>}
              </Card>
            </div>
            <Card title="Buffer pair after this token" subtitle="lb = lexemeBegin, fwd = forward; yellow cells hold the lexeme">
              {step.buffer ? <>
                <BufferPair b={step.buffer} />
                <p className="mt-3 text-xs text-slate-500">Half reloads so far: {step.buffer.reloads}. When forward reaches the eof at the end of a half, the other half is loaded with the next chunk.</p>
              </> : <Alert tone="info">Set the buffer half size to 64 or less to see the buffer.</Alert>}
            </Card>
          </div>
        ))}

        {tab === "tokens" && data && (
          <Table mono head={["Pos", "Lexeme", "Token", "Attribute"]}
            rows={tokens.filter((t) => t.kind !== "eof").map((t) => [`${t.line}:${t.col}`, t.lexeme, <span className={`tk-${t.kind}`}>{t.type}</span>, t.attribute])} />
        )}
        {tab === "names" && data && (
          <div className="max-w-md space-y-3">
            <p className="text-sm text-slate-500">Each identifier is stored once; its token's attribute is the index here.</p>
            <Table mono head={["#", "Name"]} rows={data.names.map((nm, i) => [i, nm])} />
          </div>
        )}
        {tab === "errors" && data && (data.errors.length === 0
          ? <Alert tone="success" title="No lexical errors." />
          : <div className="space-y-3">{data.errors.map((e, i) => <ErrorBox key={i} error={e} source={src} />)}</div>)}
        {tab === "diagrams" && diagrams.data && (
          <div className="space-y-5">
            {Object.entries(diagrams.data).map(([name, d]) => (
              <Card key={name} title={d.title}><Graphviz dot={diagramDot(d, [], dark)} /></Card>
            ))}
            <p className="text-sm text-slate-500">A state marked * retracts the forward pointer by one character: the last character read is not part of the lexeme.</p>
          </div>
        )}
      </div>
    </>
  );
}
