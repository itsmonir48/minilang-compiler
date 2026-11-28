import { Download } from "lucide-react";
import { useState } from "react";
import { StepPlayer } from "../components/StepPlayer";
import { Trace } from "../components/Trace";
import { TreeView } from "../components/TreeView";
import { Card, Code, ErrorBox, Loading, PageHeader, Pill, Presets, Segmented, TextInput } from "../components/ui";
import { Workspace } from "../components/Workspace";
import { api, isError, type TreeNode } from "../lib/api";
import { useDebounced, useRequest, useStored } from "../lib/hooks";

const EXAMPLES = ["a + b * (c - 2)", "9 - 5 + 2", "a + b * c", "(a + b) * c", "x / y / z", "a + * b"];

/** Graphviz DOT of a tree, for the download button. */
function toDot(root: TreeNode) {
  const lines = ["digraph T {", "  node [shape=plaintext, fontname=Helvetica];", "  edge [arrowhead=none];"];
  let n = 0;
  const visit = (t: TreeNode): string => {
    const id = `n${n++}`;
    const label = t.lexeme !== null && t.lexeme !== t.symbol ? `${t.symbol} (${t.lexeme})` : t.symbol;
    lines.push(`  ${id} [label="${label.replace(/["\\]/g, "\\$&")}"];`);
    for (const c of t.children) lines.push(`  ${id} -> ${visit(c)};`);
    return id;
  };
  visit(root);
  lines.push("}");
  return lines.join("\n") + "\n";
}

export default function ParseTree() {
  const [expr, setExpr] = useStored("pt:expr", EXAMPLES[0]);
  const [order, setOrder] = useState<"leftmost" | "rightmost">("leftmost");
  const [k, setK] = useState<number | null>(null);
  const de = useDebounced(expr, 250);
  const { data } = useRequest(() => api.parsetree(de), [de]);

  const download = (t: TreeNode) => {
    const url = URL.createObjectURL(new Blob([toDot(t)], { type: "text/vnd.graphviz" }));
    Object.assign(document.createElement("a"), { href: url, download: "parse_tree.dot" }).click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <PageHeader eyebrow="Syntax-directed translation" title="Expression → Parse Tree"
        description="Type an expression and see its parse tree and syntax tree side by side, with the leftmost and rightmost derivations step by step."
        chips={["2.2 Parse trees", "2.8 Syntax trees", "4.2 Derivations"]} />

      <Workspace id="parsetree" sideWidth={380} side={<>
        <Card>
          <div className="space-y-4">
            <TextInput label="Expression" hint="tokenized by the Phase 1 lexer" value={expr}
              onChange={(v) => { setExpr(v); setK(null); }} placeholder="e.g. a + b * (c - 2)" />
            <Presets items={EXAMPLES.map((v) => ({ label: v, value: v }))} onPick={(v) => { setExpr(v); setK(null); }} />
            {data && !isError(data) && (
              <div className="flex flex-wrap items-center gap-1.5 text-sm">
                <span className="mr-1 text-slate-500">Tokens:</span>{data.tokens.map((t, i) => <Pill key={i}>{t}</Pill>)}
              </div>
            )}
          </div>
        </Card>
        <Card title="Grammar"><Code className="text-[14px]">{data && !isError(data) ? data.grammar : "E → E + T | E - T | T\nT → T * F | T / F | F\nF → ( E ) | id | num"}</Code></Card>
      </>}>

      {!data ? <Loading lines={6} /> : isError(data) ? <ErrorBox error={data.error} source={de} /> : (() => {
        const d = data[order];
        const cur = Math.min(k ?? d.lines.length - 1, d.lines.length - 1);
        return (
          <div className="space-y-6">
            <div className="grid gap-5 [&>*]:min-w-0 2xl:grid-cols-[1.6fr_1fr]">
              <Card title="Parse tree" subtitle={`${data.nodes} nodes, height ${data.height}; the leaves, read left to right, are the expression`}
                actions={<button onClick={() => download(data.tree)} className="flex items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"><Download className="h-3.5 w-3.5" />.dot</button>}>
                <TreeView root={data.tree} />
              </Card>
              <Card title="Syntax tree (AST)" subtitle={`${data.ast_nodes} nodes; the chain steps E → T → F and the parentheses are gone, the grouping stays`}>
                <TreeView root={data.ast} alignLeaves={false} />
              </Card>
            </div>
            <Card title="Derivations of this tree" subtitle="both build the same tree; only the order in which the nonterminals are expanded differs"
              actions={<Segmented value={order} onChange={(o) => { setOrder(o); setK(null); }}
                options={[{ id: "leftmost", label: "Leftmost" }, { id: "rightmost", label: "Rightmost" }]} />}>
              <div className="space-y-4">
                <StepPlayer count={d.lines.length} value={cur} onChange={setK} label="Step" />
                <div className="grid gap-5 [&>*]:min-w-0 2xl:grid-cols-[1fr_1.4fr]">
                  <Trace lines={d.lines.map((l, i) => (i === 0 ? "     " : order === "leftmost" ? "⇒lm  " : "⇒rm  ") + l)}
                    kinds={d.lines.map(() => "")} current={cur} onPick={setK} maxHeight={480} />
                  <TreeView root={d.trees[cur]} />
                </div>
              </div>
            </Card>
          </div>
        );
      })()}
      </Workspace>
    </>
  );
}
