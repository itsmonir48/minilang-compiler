import { ArrowRight, BookOpen, FileCode2, Layers, Library } from "lucide-react";
import { Link } from "react-router-dom";
import { Graphviz } from "../components/Graphviz";
import { Card, Code } from "../components/ui";
import { api } from "../lib/api";
import { useDarkMode, useRequest } from "../lib/hooks";
import { PAGES } from "../lib/nav";

// compiler stages and whether they are built yet (see ROADMAP.md)
const STAGES: [string, string, boolean][] = [
  ["Lexer", "Ch 3", true], ["Parser", "Ch 2.4 / 4", false], ["AST", "Ch 2.8", false],
  ["Semantic check", "Ch 2.7", false], ["Three-address code", "Ch 2.8", false],
  ["Run", "interpreter", false],
];

function pipelineDot(dark: boolean) {
  const text = dark ? "#cbd5e1" : "#334155";
  const muted = dark ? "#475569" : "#cbd5e1";
  const lines = [
    "digraph G { rankdir=LR; bgcolor=transparent; nodesep=0.25; ranksep=0.35;",
    `node [shape=box, style="rounded,filled", fontname="Helvetica", fontsize=12, margin="0.2,0.1", penwidth=1.2];`,
    `edge [color="${muted}", arrowsize=0.7];`,
    `src [label="source.mini", shape=note, fillcolor="${dark ? "#1e293b" : "#f8fafc"}", color="${muted}", fontcolor="${text}"];`,
  ];
  let prev = "src";
  STAGES.forEach(([name, ch, done], i) => {
    const style = done
      ? `fillcolor="#2b5fb3", color="#2b5fb3", fontcolor="white"`
      : `fillcolor="transparent", color="${muted}", fontcolor="${dark ? "#94a3b8" : "#64748b"}", style="rounded,dashed"`;
    lines.push(`n${i} [label="${name}\\n${ch}", ${style}];`, `${prev} -> n${i};`);
    prev = `n${i}`;
  });
  lines.push("}");
  return lines.join("\n");
}

export default function Home() {
  const dark = useDarkMode();
  const info = useRequest(api.info, []);
  const examples = useRequest(api.examples, []);
  const factorial = examples.data?.find((e) => e.name === "factorial")?.source ?? "";
  const stats = [
    { v: PAGES.length, l: "Interactive pages", icon: Layers },
    { v: 3, l: "Textbook chapters", icon: BookOpen },
    { v: info.data?.grammars ?? "–", l: "Textbook grammars", icon: Library },
    { v: info.data?.examples ?? "–", l: "Example programs", icon: FileCode2 },
  ];
  return (
    <div className="space-y-10">
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-navy-950 via-brand-900 to-brand-700 px-8 py-10 text-white shadow-xl shadow-brand-900/20 sm:px-12">
        <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-brand-400/20 blur-3xl" />
        <div className="pointer-events-none absolute bottom-0 right-10 font-mono text-[180px] font-bold leading-none text-white/[0.04]">{"{ }"}</div>
        <div className="relative">
          <div className="text-xs font-bold uppercase tracking-[0.18em] text-brand-300">CIT 412 · Compiler Design and Automata Theory Sessional</div>
          <h1 className="mt-3 text-4xl font-bold tracking-tight sm:text-5xl">MiniLang Compiler Studio</h1>
          <p className="mt-4 max-w-3xl text-[16px] leading-relaxed text-slate-300">
            A compiler for a small C-like language, MiniLang, and a workbench that runs the
            algorithms of Chapters 2–4 of the Dragon Book step by step: tokens, transition
            diagrams, translation schemes, parse trees, FIRST/FOLLOW, LL(1) tables and parser traces.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link to="/lexer" className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-brand-800 shadow transition hover:bg-brand-50">
              Start with the lexer <ArrowRight className="h-4 w-4" />
            </Link>
            <Link to="/grammar-workbench" className="inline-flex items-center gap-2 rounded-lg border border-white/25 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/10">
              Open the grammar workbench
            </Link>
          </div>
          <div className="mt-9 grid grid-cols-2 gap-6 border-t border-white/15 pt-6 sm:grid-cols-4">
            {stats.map((s) => (
              <div key={s.l} className="flex items-center gap-3">
                <s.icon className="h-5 w-5 text-brand-300" />
                <div>
                  <div className="text-2xl font-bold tabular-nums">{s.v}</div>
                  <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">{s.l}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section>
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">Explore</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Each page covers one group of lab topics. Type your own input or load an example, then step through the algorithm.</p>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {PAGES.map((p) => (
            <Link key={p.path} to={p.path}
              className="group flex flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-brand-700">
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-50 text-brand-600 transition group-hover:bg-brand-600 group-hover:text-white dark:bg-brand-900/50 dark:text-brand-300">
                  <p.icon className="h-5 w-5" />
                </div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-brand-600 dark:text-brand-400">{p.tag}</span>
              </div>
              <h3 className="mt-4 text-[16px] font-semibold text-slate-900 dark:text-white">{p.title}</h3>
              <p className="mt-1.5 flex-1 text-sm leading-relaxed text-slate-500 dark:text-slate-400">{p.text}</p>
              <div className="mt-4 flex items-center gap-1 text-sm font-semibold text-brand-600 dark:text-brand-400">
                Open <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" />
              </div>
            </Link>
          ))}
        </div>
      </section>

      <Card title="Compiler pipeline" subtitle="Blue: built. Dashed: planned in the next phases (see ROADMAP.md).">
        <Graphviz dot={pipelineDot(dark)} />
      </Card>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3" title="MiniLang in one example" subtitle="examples/factorial.mini — expected output 120">
          <Code>{factorial || "…"}</Code>
        </Card>
        <Card className="lg:col-span-2" title="The language" subtitle="C-like, small enough to compile by hand">
          <dl className="space-y-3 text-sm">
            {[
              ["Types", "int, float"],
              ["Statements", "assignment, if / else, while, { } blocks, print"],
              ["Operators", "+ - * /, unary -, < <= > >= == !=, && || !"],
              ["Comments", "// and /* */"],
              ["Semantics", "int / int truncates; division by zero is a runtime error; else binds to the nearest if"],
            ].map(([k, v]) => (
              <div key={k} className="grid grid-cols-[100px_1fr] gap-3">
                <dt className="font-semibold text-slate-900 dark:text-slate-100">{k}</dt>
                <dd className="text-slate-600 dark:text-slate-400">{v}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </div>
    </div>
  );
}
