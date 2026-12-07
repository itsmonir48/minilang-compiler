import { ArrowDownNarrowWide, ArrowUpNarrowWide, Braces, Calculator, Cpu, LayoutDashboard, Network, Repeat2, Split, Type, Workflow, type LucideIcon } from "lucide-react";

export interface NavItem { path: string; title: string; icon: LucideIcon; tag: string; text: string }

export const NAV: { group: string; items: NavItem[] }[] = [
  { group: "Overview", items: [
    { path: "/", title: "Home", icon: LayoutDashboard, tag: "", text: "" },
  ] },
  { group: "MiniLang compiler", items: [
    { path: "/compiler", title: "Compiler", icon: Cpu, tag: "Compiler",
      text: "Compile and run a whole MiniLang program: syntax tree, symbol tables, semantic errors, three-address code, and its output step by step." },
  ] },
  { group: "Lexical analysis", items: [
    { path: "/lexer", title: "Lexer", icon: Braces, tag: "Lexical analysis",
      text: "Tokens, the name table and lexical errors; the transition-diagram path of every token and the buffer pair with its pointers." },
    { path: "/strings-regex", title: "Strings & Regex", icon: Type, tag: "Lexical analysis",
      text: "Prefixes, suffixes, substrings and subsequences; test strings against the regular definitions of the lab sheet." },
  ] },
  { group: "Syntax-directed translation", items: [
    { path: "/translators", title: "Translators", icon: Repeat2, tag: "Translation",
      text: "Infix, postfix and prefix with annotated parse trees, the 2.5 translator step by step, Roman numerals and small grammars." },
    { path: "/parse-tree", title: "Parse Tree", icon: Network, tag: "Parse trees",
      text: "Expression → parse tree and syntax tree side by side; leftmost and rightmost derivations step by step." },
  ] },
  { group: "Syntax analysis", items: [
    { path: "/grammar-workbench", title: "Grammar Workbench", icon: Workflow, tag: "Syntax analysis",
      text: "Ambiguity, L(G), left recursion removal, left factoring, FIRST and FOLLOW, and the LL(1) table with its conflicts." },
    { path: "/dangling-else", title: "Dangling Else", icon: Split, tag: "Syntax analysis",
      text: "Which if gets the else: the same statements without and with braces side by side, their output, the syntax tree and the two textbook parse trees." },
    { path: "/top-down", title: "Top-Down Parsing", icon: ArrowDownNarrowWide, tag: "Syntax analysis",
      text: "Backtracking, predictive and table-driven LL(1) parsing, with the parse tree growing from the root down." },
    { path: "/bottom-up", title: "Bottom-Up Parsing", icon: ArrowUpNarrowWide, tag: "Syntax analysis",
      text: "SLR, canonical LR(1) and LALR: items, automaton, ACTION/GOTO table, conflicts and precedence, shift-reduce with the tree growing from the leaves." },
  ] },
  { group: "Parser generators", items: [
    { path: "/yacc-calc", title: "Yacc Calculator", icon: Calculator, tag: "Yacc / PLY",
      text: "A desk calculator generated from a Yacc-style grammar with PLY: precedence declarations and error-token recovery, with the LALR parser's every move." },
  ] },
];

export const PAGES = NAV.flatMap((g) => g.items).filter((p) => p.path !== "/");
