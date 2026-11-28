import { ArrowDownNarrowWide, Braces, LayoutDashboard, Network, Repeat2, Type, Workflow, type LucideIcon } from "lucide-react";

export interface NavItem { path: string; title: string; icon: LucideIcon; tag: string; text: string }

export const NAV: { group: string; items: NavItem[] }[] = [
  { group: "Overview", items: [
    { path: "/", title: "Home", icon: LayoutDashboard, tag: "", text: "" },
  ] },
  { group: "Chapter 3 · Lexical analysis", items: [
    { path: "/lexer", title: "Lexer", icon: Braces, tag: "Chapter 3.1–3.4",
      text: "Tokens, the name table and lexical errors; the transition-diagram path of every token and the buffer pair with its pointers." },
    { path: "/strings-regex", title: "Strings & Regex", icon: Type, tag: "Chapter 3.3",
      text: "Prefixes, suffixes, substrings and subsequences; test strings against the regular definitions of the lab sheet." },
  ] },
  { group: "Chapter 2 · Translation", items: [
    { path: "/translators", title: "Translators", icon: Repeat2, tag: "Chapter 2.2–2.5",
      text: "Infix, postfix and prefix with annotated parse trees, the 2.5 translator step by step, Roman numerals and small grammars." },
    { path: "/parse-tree", title: "Parse Tree", icon: Network, tag: "Chapter 2.2 · 2.8 · 4.2",
      text: "Expression → parse tree and syntax tree side by side; leftmost and rightmost derivations step by step." },
  ] },
  { group: "Chapter 4 · Syntax analysis", items: [
    { path: "/grammar-workbench", title: "Grammar Workbench", icon: Workflow, tag: "Chapter 4.2–4.4",
      text: "Ambiguity, L(G), left recursion removal, left factoring, FIRST and FOLLOW, and the LL(1) table with its conflicts." },
    { path: "/top-down", title: "Top-Down Parsing", icon: ArrowDownNarrowWide, tag: "Chapter 4.4",
      text: "Backtracking, predictive and table-driven LL(1) parsing, with the parse tree growing from the root down." },
  ] },
];

export const PAGES = NAV.flatMap((g) => g.items).filter((p) => p.path !== "/");
