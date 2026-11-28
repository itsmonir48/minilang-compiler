import { HighlightStyle, StreamLanguage, syntaxHighlighting } from "@codemirror/language";
import { EditorView } from "@codemirror/view";
import { tags as t } from "@lezer/highlight";
import CodeMirror from "@uiw/react-codemirror";
import { useMemo } from "react";
import { useDarkMode } from "../lib/hooks";

const KEYWORDS = new Set(["int", "float", "if", "else", "while", "print"]);

// MiniLang tokens, close to the real lexer (only used for colouring in the editor)
const minilang = StreamLanguage.define<{ inComment: boolean }>({
  startState: () => ({ inComment: false }),
  token(stream, state) {
    if (state.inComment) {
      if (stream.skipTo("*/")) { stream.next(); stream.next(); state.inComment = false; }
      else stream.skipToEnd();
      return "comment";
    }
    if (stream.eatSpace()) return null;
    if (stream.match("//")) { stream.skipToEnd(); return "comment"; }
    if (stream.match("/*")) { state.inComment = true; return "comment"; }
    if (stream.match(/^\d+(\.\d+)?([eE][+-]?\d+)?/)) return "number";
    if (stream.match(/^[A-Za-z_]\w*/)) return KEYWORDS.has(stream.current()) ? "keyword" : "variableName";
    if (stream.match(/^(<=|>=|==|!=|&&|\|\||[-+*/<>=!])/)) return "operator";
    stream.next();
    return "punctuation";
  },
});

// grammar files: heads, arrows, alternatives, ε
const grammarLang = StreamLanguage.define<{ lineStart: boolean }>({
  startState: () => ({ lineStart: true }),
  token(stream, state) {
    if (stream.sol()) state.lineStart = true;
    if (stream.eatSpace()) return null;
    if (stream.match("#")) { stream.skipToEnd(); return "comment"; }
    if (stream.match("->") || stream.match("→")) { state.lineStart = false; return "operator"; }
    if (stream.match("|")) return "operator";
    if (stream.match(/^(ε|eps|epsilon)\b/)) return "atom";
    stream.match(/^\S+/);
    if (state.lineStart) return "keyword";
    return "variableName";
  },
});

function highlight(dark: boolean) {
  return HighlightStyle.define([
    { tag: t.keyword, color: dark ? "#c4b5fd" : "#7c3aed", fontWeight: "600" },
    { tag: t.variableName, color: dark ? "#7dd3fc" : "#0369a1" },
    { tag: t.number, color: dark ? "#fdba74" : "#ea580c" },
    { tag: t.operator, color: dark ? "#f9a8d4" : "#db2777" },
    { tag: t.punctuation, color: dark ? "#94a3b8" : "#64748b" },
    { tag: t.comment, color: dark ? "#64748b" : "#94a3b8", fontStyle: "italic" },
    { tag: t.atom, color: dark ? "#fca5a5" : "#dc2626" },
  ]);
}

export function CodeEditor({ value, onChange, mode = "minilang", height = "260px" }: {
  value: string; onChange: (v: string) => void; mode?: "minilang" | "grammar"; height?: string;
}) {
  const dark = useDarkMode();
  const extensions = useMemo(() => [
    mode === "minilang" ? minilang : grammarLang,
    syntaxHighlighting(highlight(dark)),
    EditorView.theme({
      "&": { fontSize: "13.5px", backgroundColor: "transparent" },
      ".cm-content": { fontFamily: "var(--font-mono)", padding: "10px 0" },
      ".cm-gutters": { backgroundColor: "transparent", border: "none", color: dark ? "#475569" : "#94a3b8" },
      ".cm-activeLineGutter": { backgroundColor: "transparent", color: dark ? "#cbd5e1" : "#334155" },
      ".cm-activeLine": { backgroundColor: dark ? "rgba(148,163,184,0.06)" : "rgba(43,95,179,0.04)" },
      "&.cm-focused": { outline: "none" },
      ".cm-cursor": { borderLeftColor: dark ? "#e2e8f0" : "#0f172a" },
    }, { dark }),
  ], [mode, dark]);
  return (
    <div className="overflow-hidden rounded-lg border border-slate-300 bg-white shadow-sm transition focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-500/15 dark:border-slate-700 dark:bg-slate-950">
      <CodeMirror value={value} onChange={onChange} height={height} theme={dark ? "dark" : "light"}
        extensions={extensions}
        basicSetup={{ foldGutter: false, highlightActiveLine: true, autocompletion: false,
                      searchKeymap: true, bracketMatching: true }} />
    </div>
  );
}
