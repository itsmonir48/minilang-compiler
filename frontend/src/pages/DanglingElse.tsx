import { ArrowRight, TerminalSquare } from "lucide-react";
import { useState } from "react";
import { CodeEditor } from "../components/CodeEditor";
import { TreeView } from "../components/TreeView";
import { Alert, Card, Code, Loading, PageHeader, Pill, Presets, cx } from "../components/ui";
import { api, type CompileResult, type ElseOwner } from "../lib/api";
import { useDebounced, useRequest, useStored } from "../lib/hooks";

// Each preset is a pair: the same statements without and with braces. Every branch sets
// r and r is printed at the end, so both sides always print something: r = 0 means that
// no branch ran.
const prog = (init: string, body: string) =>
  `int a, b, c, r;\n${init}\nr = 0;            // 0: no branch ran\n${body}print(r);\n`;
const PAIRS: { label: string; note: string; a: string; b: string }[] = [
  { label: "a = 0, b = 0",
    note: "a is false. A: the else belongs to the inner if, so the whole inner if is skipped and r stays 0. B: the braces give the else to the outer if, so it runs and r = 2.",
    a: prog("a = 0; b = 0;", "if (a)\n    if (b) r = 1;\n    else r = 2;\n"),
    b: prog("a = 0; b = 0;", "if (a) {\n    if (b) r = 1;\n} else r = 2;\n") },
  { label: "a = 1, b = 0",
    note: "a is true, b is false. A: the inner if's else runs, r = 2. B: the else belongs to the outer if, which is true, so the else is skipped and r stays 0.",
    a: prog("a = 1; b = 0;", "if (a)\n    if (b) r = 1;\n    else r = 2;\n"),
    b: prog("a = 1; b = 0;", "if (a) {\n    if (b) r = 1;\n} else r = 2;\n") },
  { label: "three ifs",
    note: "One else after three ifs, same values on both sides. A: it goes to the third if, r = 2. B: braces give it to the first if, which is true, so r stays 0.",
    a: prog("a = 1; b = 1; c = 0;", "if (a)\n    if (b)\n        if (c) r = 1;\n        else r = 2;\n"),
    b: prog("a = 1; b = 1; c = 0;", "if (a) {\n    if (b)\n        if (c) r = 1;\n} else r = 2;\n") },
  { label: "else-if chain",
    note: "else if is the same rule applied again: every else takes the if just before it. The braces in B only write that out, so both print 4.",
    a: "int m;\nm = 72;\nif (m >= 80) print(5);\nelse if (m >= 60) print(4);\nelse if (m >= 40) print(3);\nelse print(0);\n",
    b: "int m;\nm = 72;\nif (m >= 80) { print(5); }\nelse { if (m >= 60) { print(4); }\n       else { if (m >= 40) { print(3); } else { print(0); } } }\n" },
];

const at = (p: { line: number; col: number }) => `${p.line}:${p.col}`;

function Output({ d }: { d: CompileResult }) {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
      <div className="flex items-center gap-2 border-b border-slate-800 px-4 py-2 text-xs font-medium text-slate-400">
        <TerminalSquare className="h-4 w-4" />Output
      </div>
      <pre className="min-h-16 px-4 py-3 font-mono text-[15px] leading-6 text-emerald-300">
        {d.errors.length ? <span className="text-red-400">{d.errors.map((e) => `line ${e.line}: ${e.message}`).join("\n")}</span>
          : !d.run ? null
          : d.run.output.length ? d.run.output.join("\n")
          : <span className="text-slate-500">(nothing printed: no print statement ran)</span>}
      </pre>
    </div>
  );
}

function ElseList({ elses, picked, onPick }: { elses: ElseOwner[]; picked: number; onPick: (i: number) => void }) {
  if (!elses.length) return <p className="text-sm text-slate-400">This program has no else.</p>;
  return (
    <div className="space-y-1.5">
      {elses.map((e, i) => (
        <button key={i} onClick={() => onPick(i)}
          className={cx("flex w-full flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border px-3 py-2 text-left text-sm transition",
            i === picked ? "border-brand-300 bg-brand-50 dark:border-brand-700 dark:bg-brand-900/30"
              : "border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700")}>
          <span className="font-mono font-semibold text-slate-800 dark:text-slate-100">else {at(e.else)}</span>
          <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
          <span className="font-mono font-semibold text-brand-700 dark:text-brand-300">if {at(e.owner)}</span>
          {e.alternatives.length
            ? <Pill tone="amber">dangling: could also be if {e.alternatives.map(at).join(", if ")}</Pill>
            : <Pill tone="green">only one if can take it</Pill>}
        </button>
      ))}
    </div>
  );
}

function Side({ title, tone, source, onChange }: {
  title: string; tone: "amber" | "green"; source: string; onChange: (s: string) => void;
}) {
  const ds = useDebounced(source, 300);
  const { data } = useRequest(() => api.compile(ds), [ds]);
  const [picked, setPicked] = useState(0);
  const elses = data?.elses ?? [];
  const sel = elses[Math.min(picked, elses.length - 1)];
  return (
    <div className="min-w-0 space-y-4">
      <Card title={<span className="flex items-center gap-2">{title}<Pill tone={tone}>{tone === "amber" ? "nearest if wins" : "braces decide"}</Pill></span>}
        subtitle="editable: change the values or the braces and watch the output">
        <div className="space-y-3">
          <CodeEditor value={source} onChange={onChange} height="196px" />
          {data ? <Output d={data} /> : <Loading lines={2} />}
        </div>
      </Card>
      {data && (<>
        <Card title="Which if gets each else" subtitle="click an else to mark its if in the tree (line:col)">
          <ElseList elses={elses} picked={Math.min(picked, elses.length - 1)} onPick={setPicked} />
        </Card>
        <Card title="Syntax tree" subtitle={sel ? `the highlighted node is the if at ${at(sel.owner)}, the owner of the else at ${at(sel.else)}` : "the program's AST"}>
          <TreeView root={data.ast} alignLeaves={false} showAttrs={false} minHeight={260} activePath={sel?.path ?? null} />
        </Card>
      </>)}
    </div>
  );
}

export default function DanglingElse() {
  const [a, setA] = useStored("dangling2:a", PAIRS[0].a);
  const [b, setB] = useStored("dangling2:b", PAIRS[0].b);
  const [note, setNote] = useStored("dangling2:note", PAIRS[0].note);
  const g = useRequest(api.danglingGrammar, []);
  return (
    <>
      <PageHeader eyebrow="Syntax analysis" title="Dangling Else"
        description={<>In <code className="rounded bg-slate-100 px-1.5 py-0.5 text-[13px] text-slate-700 dark:bg-slate-800 dark:text-slate-200">if (a) if (b) S1 else S2</code> the else could belong to either if, so the grammar is ambiguous. MiniLang, like C and Java, gives it to the <b className="font-semibold text-slate-700 dark:text-slate-200">nearest if</b> that has no else yet; braces move it to the outer if.</>}
        chips={["4.3.2 Eliminating ambiguity", "4.8.2 Dangling-else in LR parsing"]} />

      <div className="space-y-6">
        <div className="space-y-2">
          <Presets label="Try" items={PAIRS.map((p) => ({ label: p.label, value: p.label }))}
            onPick={(v) => { const p = PAIRS.find((x) => x.label === v)!; setA(p.a); setB(p.b); setNote(p.note); }} />
          {note && <Alert tone="info">{note}</Alert>}
        </div>

        <div className="grid gap-6 [&>*]:min-w-0 xl:grid-cols-2">
          <Side title="A · without braces" tone="amber" source={a} onChange={setA} />
          <Side title="B · with braces" tone="green" source={b} onChange={setB} />
        </div>

        <div className="grid gap-4 [&>*]:min-w-0 lg:grid-cols-3">
          {/* how the ambiguity is settled */}
          <Card title="1 · The problem">
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">The rule <code>stmt → if (expr) stmt | if (expr) stmt else stmt</code> gives two parse trees for a nested if with one else. The two trees mean different programs, so they can print different things.</p>
          </Card>
          <Card title="2 · The rule">
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">An <b>else</b> belongs to the <b>nearest if</b> before it that has no else yet. The recursive-descent parser does it by taking the else as soon as it sees it (<code>Parser.if_stmt</code>).</p>
          </Card>
          <Card title="3 · Other ways">
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">An LR parser gets the same result by choosing <b>shift</b> on its shift/reduce conflict (Bottom-Up Parsing, grammar <code>dangling_else</code>). Or the grammar is rewritten with matched and open statements (<code>dangling_else_fixed</code>).</p>
          </Card>
        </div>

        <Card title="The same question in the textbook grammar"
          subtitle={g.data ? `${g.data.count} parse trees for "${g.data.input}" (other stands for any statement)` : undefined}>
          {!g.data ? <Loading /> : (
            <div className="space-y-4">
              <Code className="text-[12.5px] leading-6">{g.data.grammar}</Code>
              <div className="grid gap-4 [&>*]:min-w-0 2xl:grid-cols-2">
                {g.data.trees.map((t, i) => (
                  <div key={i} className={cx("rounded-xl border p-3", t.nearest ? "border-emerald-300 dark:border-emerald-800" : "border-slate-200 dark:border-slate-800")}>
                    <div className="mb-2 flex flex-wrap items-center gap-2 text-sm font-medium">
                      Tree {i + 1}: {t.nearest ? "the else belongs to the inner if" : "the else belongs to the outer if"}
                      {t.nearest ? <Pill tone="green">MiniLang chooses this</Pill> : <Pill>not chosen</Pill>}
                    </div>
                    <TreeView root={t.tree} minHeight={240} />
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
