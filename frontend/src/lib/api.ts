// Typed client for the Python API (minilang/webapi.py).

export interface ApiError { kind: string; message: string; line: number; col: number }
export interface TreeNode {
  symbol: string; lexeme: string | null; attrs: Record<string, string>;
  children: TreeNode[]; pending?: boolean;
}

export interface Token { type: string; kind: string; lexeme: string; attribute: string; line: number; col: number }
export interface BufferSnap {
  n: number; buf: string[]; lexeme_begin: number; forward: number;
  half_chunk: number[]; reloads: number; valid: boolean[]; lexeme: number[];
}
export interface LexStep { token: Token; path: string[]; diagram: string | null; buffer?: BufferSnap }
export interface LexResult { steps: LexStep[]; errors: ApiError[]; names: string[]; reloads: number }
export interface Diagram {
  title: string;
  states: { id: string; label: string; action: string; kind: string }[];
  edges: { from: string; to: string; label: string }[];
}
export interface StringsResult {
  prefixes: string[]; suffixes: string[]; proper_prefixes: string[]; proper_suffixes: string[];
  substrings: string[]; subsequences: string[] | null; repeated: boolean;
  counts: { kind: string; actual: number; formula: number }[];
}
export interface RegexDef { name: string; description: string; pattern: string | null; note: string | null }
export interface TranslateResult {
  infix: string; postfix: string; prefix: string; value: string | null; value_note: string | null;
  tree: TreeNode; scheme: string[]; trace: { depth: number; action: string; output: string }[];
}
export interface RomanResult { result: string; tree: TreeNode; scheme: string[] }
export interface CheckResult {
  grammar: string; tree: TreeNode | null; member?: boolean; value?: number | null;
  rows?: { string: string; value: number; member: boolean; divisible: boolean }[];
}
export interface Derivation { lines: string[]; trees: TreeNode[] }
export interface ParseTreeResult {
  tokens: string[]; tree: TreeNode; ast: TreeNode; grammar: string;
  nodes: number; height: number; ast_nodes: number; leftmost: Derivation; rightmost: Derivation;
}
export interface GrammarInfo { start: string; nonterminals: string[]; terminals: string[]; productions: string[]; text: string }
export interface LL1Table { columns: string[]; rows: { nonterminal: string; cells: string[][] }[] }
export interface Analysis {
  grammar: GrammarInfo;
  left_recursive: Record<string, string[]>;
  first: Record<string, string[]>; follow: Record<string, string[]>; nullable: Record<string, boolean>;
  first_passes: Record<string, string[]>[]; follow_passes: Record<string, string[]>[];
  ll1: LL1Table & { conflicts: { nonterminal: string; terminal: string; productions: string[] }[] };
  left_recursion: Record<"general" | "immediate", { steps: string[]; grammar: string; still: string[] }>;
  left_factor: { steps: string[]; grammar: string; changed: boolean; ll1: boolean; conflicts: string[] };
}
export interface DeriveResult {
  tokens: string[]; count: number; complete: boolean; count_text: string; explored: number;
  trees: { tree: TreeNode; leftmost: string[]; rightmost: string[] }[];
}
export interface TopDownStep {
  action: string; kind: string; depth: number; input: string; stack: string[] | null;
  active: number[] | null; tree: TreeNode; hit: [string, string] | null;
}
export interface TopDownResult {
  refusal: { reason: string; suggestion: string | null; suggestion_ok: boolean } | null;
  grammar?: GrammarInfo; accepted?: boolean; error?: ApiError | null;
  steps?: TopDownStep[]; ll1?: LL1Table | null;
}
export interface Example { name: string; source: string }
export interface Scope {
  id: number; depth: number; line: number; parent: number | null;
  symbols: { name: string; type: string; line: number; col: number; unique: string }[];
}
export interface TacInstr { text: string; op: string; arg1: string; arg2: string; result: string; label: boolean }
export interface RunTrace { pc: number; instruction: string; changed: Record<string, string>; output: string | null }
export interface CompileResult {
  tokens: number; statements: number; ast: TreeNode; errors: ApiError[]; warnings: ApiError[];
  recoveries: { error: ApiError; skipped: string[]; resumed_at: string }[];
  stages: { lexer: boolean; parser: boolean; semantic: boolean | null };
  scopes: Scope[] | null; tac: TacInstr[] | null;
  run: { output: string[]; error: ApiError | null; steps: number; memory: Record<string, string>; trace: RunTrace[] } | null;
  elses: ElseOwner[];
}
export interface Pos { line: number; col: number }
/** Dangling else: which if got this else, and which other ifs the grammar would allow. */
export interface ElseOwner { else: Pos; owner: Pos; path: number[]; alternatives: Pos[] }
export interface DanglingGrammar { grammar: string; input: string; count: number; trees: { tree: TreeNode; nearest: boolean }[] }
export interface LRStep {
  states: number[]; symbols: string[]; input: string[]; action: string; kind: string;
  handle: [number, number] | null; forest: TreeNode;
}
export interface LRConflict {
  state: number; symbol: string; kind: string; candidates: string[]; chosen: string | null;
  reason: string; by_precedence: boolean; from_merge: boolean;
}
export interface BottomUpResult {
  grammar: GrammarInfo; precedence: string; productions: string[]; states: string[][];
  merged_from: number[][] | null; transitions: { from: number; symbol: string; to: number }[];
  table: { terminals: string[]; nonterminals: string[]; rows: { state: number; action: string[]; goto: (number | null)[] }[] };
  conflicts: LRConflict[];
  compare: { method: string; states: number; conflicts: number; by_default: number; by_precedence: number; from_merge: number; in_class: boolean }[];
  run: { accepted: boolean; error: ApiError | null; forms: string[]; steps: LRStep[] } | null;
  error?: ApiError;
}
export interface CalcResult {
  lines: { line: number; text: string; values: string[]; recovered: boolean;
           messages: { line: number; col: number; message: string; kind: string }[] }[];
  variables: Record<string, string>;
  trace: { state: number; stack: string; action: string }[]; trace_total: number;
}
export interface GrammarFile { name: string; description: string; text: string }

export type Result<T> = T | { error: ApiError };
export const isError = (r: unknown): r is { error: ApiError } =>
  typeof r === "object" && r !== null && "error" in r && !!(r as { error: unknown }).error &&
  !("steps" in r);

async function call<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api/${path}`, body === undefined ? undefined : {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  return res.json() as Promise<T>;
}

export const api = {
  info: () => call<{ version: string; examples: number; grammars: number }>("info"),
  examples: () => call<Example[]>("examples"),
  grammars: () => call<GrammarFile[]>("grammars"),
  diagrams: () => call<Record<string, Diagram>>("diagrams"),
  compile: (source: string) => call<CompileResult>("compile", { source }),
  danglingGrammar: () => call<DanglingGrammar>("dangling/grammar"),
  lex: (source: string, half_size: number) => call<LexResult>("lex", { source, half_size }),
  strings: (s: string) => call<StringsResult>("strings", { s }),
  regexDefs: () => call<RegexDef[]>("regex"),
  regex: (name: string, strings: string[]) =>
    call<{ results: { string: string; match: boolean }[] }>("regex", { name, strings }),
  translate: (text: string, notation: string) =>
    call<Result<TranslateResult>>("translate", { text, notation }),
  roman: (text: string) => call<Result<RomanResult>>("roman", { text }),
  check: (grammar: string, text: string, table?: number) =>
    call<Result<CheckResult>>("check", { grammar, text, table }),
  parsetree: (expr: string) => call<Result<ParseTreeResult>>("parsetree", { expr }),
  analyze: (text: string) => call<Result<Analysis>>("grammar/analyze", { text }),
  derive: (text: string, input: string) => call<Result<DeriveResult>>("grammar/derive", { text, input }),
  language: (text: string, max_len: number) =>
    call<Result<{ strings: string[]; complete: boolean }>>("grammar/language", { text, max_len }),
  topdown: (text: string, method: string, input: string, use_transformed: boolean) =>
    call<TopDownResult & { error?: ApiError | null }>("topdown", { text, method, input, use_transformed }),
  bottomup: (text: string, method: string, input: string) =>
    call<BottomUpResult>("bottomup", { text, method, input }),
  calc: (text: string) => call<CalcResult>("calc", { text, trace: true }),
  calcSpec: () => call<{ spec: string; grammar: string; report: string }>("calc/spec"),
  compare: (text: string, input: string) =>
    call<{ method: string; result: string; steps: number | null; why: string }[]>(
      "topdown/compare", { text, method: "ll1", input, use_transformed: true }),
};
