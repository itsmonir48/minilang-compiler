import { Check, ChevronRight, Clock, X } from "lucide-react";
import { useState } from "react";
import { CodeEditor } from "../components/CodeEditor";
import { TreeView } from "../components/TreeView";
import { Alert, Card, ErrorBox, Loading, Metric, PageHeader, Pill, Presets, Tabs, cx } from "../components/ui";
import { api } from "../lib/api";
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

type Stage = { name: string; state: "done" | "error" | "planned" };

function Pipeline({ stages }: { stages: Stage[] }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {stages.map((s, i) => (
        <div key={s.name} className="flex items-center gap-1.5">
          {i > 0 && <ChevronRight className="h-4 w-4 text-slate-300 dark:text-slate-600" />}
          <div className={cx("flex items-center gap-1.5 rounded-full border px-3 py-1 text-[13px] font-medium",
            s.state === "done" && "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300",
            s.state === "error" && "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300",
            s.state === "planned" && "border-dashed border-slate-300 text-slate-400 dark:border-slate-700")}>
            {s.state === "done" ? <Check className="h-3.5 w-3.5" /> : s.state === "error" ? <X className="h-3.5 w-3.5" /> : <Clock className="h-3.5 w-3.5" />}
            {s.name}
          </div>
        </div>
      ))}
    </div>
  );
}

type Tab = "ast" | "errors";

export default function Compiler() {
  const [source, setSource] = useStored("compiler:src", DEFAULT);
  const [tab, setTab] = useState<Tab>("ast");
  const [positions, setPositions] = useState(false);
  const examples = useRequest(api.examples, []);
  const src = useDebounced(source, 300);
  const { data } = useRequest(() => api.compile(src), [src]);

  const lexErr = data?.errors.some((e) => e.kind === "lexer");
  const synErr = data?.errors.some((e) => e.kind === "parser");
  const stages: Stage[] = [
    { name: "Lexer", state: lexErr ? "error" : "done" },
    { name: "Parser", state: synErr ? "error" : "done" },
    { name: "Syntax tree", state: data?.errors.length ? "error" : "done" },
    { name: "Semantic check", state: "planned" },
    { name: "Three-address code", state: "planned" },
    { name: "Run", state: "planned" },
  ];

  return (
    <>
      <PageHeader eyebrow="MiniLang compiler" title="Compiler"
        description="Compile a whole MiniLang program. The lexer and the recursive-descent parser build the syntax tree; with panic-mode recovery every lexical and syntax error is found in one run."
        chips={["2.4 Recursive descent", "2.8 Syntax trees", "4.1.4 Panic-mode recovery"]} />

      <Card className="mb-5"><Pipeline stages={stages} /></Card>

      <div className="grid gap-6 [&>*]:min-w-0 xl:grid-cols-[1.1fr_1fr]">
        <Card className="min-w-0" title="Program" subtitle="Type freely, or load an example to start from.">
          <div className="space-y-4">
            {examples.data && <Presets items={examples.data.map((e) => ({ label: e.name, value: e.source }))} onPick={setSource} />}
            <CodeEditor value={source} onChange={setSource} height="360px" />
          </div>
        </Card>
        <div className="min-w-0 space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <Metric label="Tokens" value={data?.tokens ?? "–"} />
            <Metric label="Statements" value={data?.statements ?? "–"} />
            <Metric label="Errors" value={data?.errors.length ?? "–"} tone={data?.errors.length ? "bad" : "good"} />
          </div>
          {!data ? <Loading /> : data.errors.length === 0
            ? <Alert tone="success" title="No lexical or syntax errors.">The program is syntactically correct; its syntax tree is below.</Alert>
            : <Alert tone="error" title={`${data.errors.length} error${data.errors.length > 1 ? "s" : ""} found in one run`}>
              Panic-mode recovery skipped to a safe token after each error and went on. See the Errors tab.
            </Alert>}
          {data && data.errors.slice(0, 3).map((e, i) => <ErrorBox key={i} error={e} source={src} />)}
          {data && data.errors.length > 3 && <p className="text-sm text-slate-500">… and {data.errors.length - 3} more in the Errors tab.</p>}
        </div>
      </div>

      {data && (
        <div className="mt-8">
          <Tabs<Tab> value={tab} onChange={setTab} tabs={[
            { id: "ast", label: "Syntax tree (AST)" },
            { id: "errors", label: `Errors & recovery${data.errors.length ? ` (${data.errors.length})` : ""}` }]} />
          {tab === "ast" && (
            <Card title="Abstract syntax tree" subtitle="statements under Program; operators are interior nodes; names and numbers are leaves"
              actions={<label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                <input type="checkbox" checked={positions} onChange={(e) => setPositions(e.target.checked)} className="accent-brand-600" />line:col</label>}>
              {data.ast.children.length
                ? <TreeView root={data.ast} alignLeaves={false} showAttrs={positions} minHeight={300} />
                : <p className="py-6 text-center text-sm text-slate-400">No statements.</p>}
            </Card>
          )}
          {tab === "errors" && (data.errors.length === 0
            ? <Alert tone="success" title="No errors." />
            : <div className="space-y-4">
              {data.errors.map((e, i) => {
                const rc = data.recoveries.find((r) => r.error.line === e.line && r.error.col === e.col && r.error.message === e.message);
                return (
                  <div key={i} className="space-y-2">
                    <ErrorBox error={e} source={src} />
                    {rc && (
                      <div className="ml-7 flex flex-wrap items-center gap-1.5 text-sm text-slate-600 dark:text-slate-400">
                        <span className="font-medium">Panic mode:</span>
                        {rc.skipped.length ? <>skipped {rc.skipped.map((t, j) => <Pill key={j} tone="red">{t}</Pill>)}</> : <span>skipped nothing</span>}
                        <span>→ resumed at</span><Pill tone="green">{rc.resumed_at}</Pill>
                      </div>
                    )}
                    {!rc && e.kind === "lexer" && <p className="ml-7 text-sm text-slate-500">Lexical error: the lexer reported it and skipped the bad characters.</p>}
                  </div>
                );
              })}
              <p className="text-xs text-slate-500">Synchronizing tokens: <code>;</code> (consumed) and <code>{"{ } int float if while print"}</code> (a new statement starts there).</p>
            </div>)}
        </div>
      )}
    </>
  );
}
