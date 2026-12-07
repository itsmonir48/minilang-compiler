"""JSON API over the MiniLang engine, used by the React web interface (frontend/).

Run:  minilang ui     (or: uvicorn minilang.webapi:app --reload)

Every endpoint only calls the engine and turns its results into JSON. No algorithm lives
here, so the engine tests also cover what the web interface shows. Errors in the user's
input are returned as {"error": {...}} with HTTP 200, so the page can show them next to
the input; only malformed requests give HTTP 4xx.
"""

from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from minilang import __version__
from minilang import regex_tools as rt
from minilang import translators as tr
from minilang.diagrams import DIAGRAMS, diagram_for_path
from minilang.errors import CompileError
from minilang.grammar import bottomup as bu
from minilang.grammar import derivation as dv
from minilang.grammar import topdown as td
from minilang.grammar import transforms as tf
from minilang.grammar.first_follow import first_follow, sort_syms
from minilang.grammar.grammar import (END, EPS, Grammar, grammar_comment, grammar_names,
                                      grammar_path, tokenize_input)
from minilang.grammar.ll1 import build_ll1, input_text, node_at
from minilang.ast_nodes import to_tree as ast_to_tree
from minilang.dangling import else_owners
from minilang.lexer import Lexer
from minilang.compiler import compile_source
from minilang.parse_tree import (EXPR_GRAMMAR, derivation_lines, leftmost_sequence,
                                 parse_expression, partial_tree)
from minilang.tokens import RELOP_TEXT, Token, TokenType as T
from minilang.tree import Node

ROOT = Path(__file__).resolve().parent.parent
EXAMPLES = ROOT / "examples"
DIST = ROOT / "frontend" / "dist"

app = FastAPI(title="MiniLang Compiler Studio API", version=__version__)

# ----------------------------------------------------------------------------- helpers

KEYWORDS = {T.INT, T.FLOAT, T.IF, T.ELSE, T.WHILE, T.PRINT}
OPERATORS = {T.RELOP, T.PLUS, T.MINUS, T.STAR, T.SLASH, T.ASSIGN, T.AND, T.OR, T.NOT}


def err(e: CompileError) -> dict:
    return {"error": {"kind": e.kind, "message": e.message, "line": e.line, "col": e.col}}


def err_json(e: CompileError) -> dict:
    return err(e)["error"]


def tree(node: Node | None, faded_nonterminals: Grammar | None = None) -> dict | None:
    """A tree as nested JSON. `faded_nonterminals`: mark leaves that are unexpanded
    nonterminals of this grammar (a tree that is still growing)."""
    if node is None:
        return None
    out = {"symbol": node.symbol, "lexeme": node.lexeme,
           "attrs": {k: ("-" if v is None else (v if v != "" else EPS) if isinstance(v, str)
                         else str(v)) for k, v in node.attrs.items()},
           "children": [tree(c, faded_nonterminals) for c in node.children]}
    if faded_nonterminals is not None and node.is_leaf and \
            faded_nonterminals.is_nonterminal(node.symbol):
        out["pending"] = True
    return out


def token_kind(tok: Token) -> str:
    if tok.type in KEYWORDS:
        return "keyword"
    if tok.type is T.ID:
        return "identifier"
    if tok.type in (T.NUM, T.REAL):
        return "number"
    if tok.type in OPERATORS:
        return "operator"
    if tok.type is T.EOF:
        return "eof"
    return "punctuation"


def token_attr(tok: Token) -> str:
    if tok.type is T.ID:
        return f"name #{tok.value}"
    if tok.type is T.RELOP:
        return f"{tok.value} ({RELOP_TEXT[tok.value]})"
    return "-" if tok.value is None else repr(tok.value)


def valid_cells(snap: dict) -> list[bool]:
    n, buf = snap["n"], snap["buf"]
    valid = [False] * (2 * n + 2)
    for start in (0, n + 1):
        for i in range(start, start + n):
            if buf[i] == "\0":
                break
            valid[i] = True
    return valid


def lexeme_cells(snap: dict) -> list[int]:
    n, lb, fw = snap["n"], snap["lexeme_begin"], snap["forward"]
    size, cells, j = 2 * n + 2, [], lb
    while j != fw and len(cells) < size:
        if j not in (n, 2 * n + 1):
            cells.append(j)
        j = (j + 1) % size
    return cells


def grammar_json(g: Grammar) -> dict:
    return {"start": g.start, "nonterminals": g.nonterminals, "terminals": g.terminals,
            "productions": [str(p) for p in g.productions], "text": g.to_text()}


def parse_grammar(text: str) -> Grammar:
    return Grammar.parse(text)


# ----------------------------------------------------------------------------- meta

@app.get("/api/info")
def info() -> dict:
    return {"version": __version__, "examples": len(list(EXAMPLES.glob("*.mini"))),
            "grammars": len(grammar_names())}


@app.get("/api/examples")
def examples() -> list[dict]:
    return [{"name": p.stem, "source": p.read_text(encoding="utf-8")}
            for p in sorted(EXAMPLES.glob("*.mini"))]


@app.get("/api/grammars")
def grammars() -> list[dict]:
    out = []
    for name in grammar_names():
        body = [ln for ln in grammar_path(name).read_text(encoding="utf-8").splitlines()
                if not ln.startswith("#")]
        out.append({"name": name, "description": grammar_comment(name),
                    "text": "\n".join(body).strip() + "\n"})
    return out


# ----------------------------------------------------------------------------- Chapter 3

class LexRequest(BaseModel):
    source: str = Field(max_length=200_000)
    half_size: int = Field(default=16, ge=1, le=8192)


@app.post("/api/lex")
def lex(req: LexRequest) -> dict:
    lexer = Lexer(req.source, half_size=req.half_size)
    keep = req.half_size <= 64
    steps = []
    while True:
        tok = lexer.next_token()
        step = {"token": {"type": tok.type.value, "kind": token_kind(tok), "lexeme": tok.lexeme,
                          "attribute": token_attr(tok), "line": tok.line, "col": tok.col},
                "path": [str(s) for s in lexer.path], "diagram": diagram_for_path(lexer.path)}
        if keep:
            snap = lexer.buf.snapshot()
            step["buffer"] = {"n": snap["n"], "buf": snap["buf"],
                              "lexeme_begin": snap["lexeme_begin"],
                              "forward": snap["forward"], "half_chunk": snap["half_chunk"],
                              "reloads": snap["reloads"], "valid": valid_cells(snap),
                              "lexeme": lexeme_cells(snap)}
        steps.append(step)
        if tok.type is T.EOF:
            break
    return {"steps": steps, "errors": [err_json(e) for e in lexer.errors.errors],
            "names": list(lexer.names.names), "reloads": lexer.buf.reloads}


@app.get("/api/diagrams")
def diagrams() -> dict:
    out = {}
    for name, (title, states, edges) in DIAGRAMS.items():
        out[name] = {
            "title": title,
            "states": [{"id": str(s), "label": label.split("\\n")[0],
                        "action": label.split("\\n")[1] if "\\n" in label else "",
                        "kind": kind} for s, (label, kind) in states.items()],
            "edges": [{"from": str(a), "to": str(b), "label": lab} for a, b, lab in edges],
        }
    return out


class StringRequest(BaseModel):
    s: str = Field(max_length=16)


@app.post("/api/strings")
def strings(req: StringRequest) -> dict:
    s = req.s
    key = lambda x: (len(x), x)  # noqa: E731
    actual, formula = rt.string_report(s), rt.count_formulas(len(s))
    return {
        "prefixes": rt.prefixes(s), "suffixes": rt.suffixes(s),
        "proper_prefixes": rt.proper_prefixes(s), "proper_suffixes": rt.proper_suffixes(s),
        "substrings": sorted(rt.substrings(s), key=key),
        "subsequences": sorted(rt.subsequences(s), key=key) if len(s) <= 12 else None,
        "counts": [{"kind": k, "actual": actual[k], "formula": formula[k]} for k in actual],
        "repeated": len(set(s)) < len(s),
    }


@app.get("/api/regex")
def regex_definitions() -> list[dict]:
    return [{"name": d.name, "description": d.description, "pattern": d.pattern,
             "note": d.note} for d in rt.DEFINITIONS]


class RegexRequest(BaseModel):
    name: str
    strings: list[str] = Field(max_length=200)


@app.post("/api/regex")
def regex_check(req: RegexRequest) -> dict:
    if req.name not in rt.BY_NAME:
        raise HTTPException(404, f"unknown definition {req.name!r}")
    d = rt.BY_NAME[req.name]
    return {"results": [{"string": s, "match": bool(d.check(s))} for s in req.strings]}


# ----------------------------------------------------------------------------- compiler

class SourceRequest(BaseModel):
    source: str = Field(max_length=200_000)


@app.post("/api/compile")
def compile_program(req: SourceRequest) -> dict:
    """The whole compiler: tokens, syntax tree, symbol tables, errors and warnings,
    three-address code, and the output of running it."""
    c = compile_source(req.source)
    r = c.parsed
    out: dict = {
        "tokens": len([t for t in r.tokens if t.type is not T.EOF]),
        "statements": len(r.program.stmts),
        "ast": tree(ast_to_tree(r.program)),
        "errors": [err_json(e) for e in c.errors],
        "warnings": [err_json(w) for w in c.warnings],
        "recoveries": [{"error": err_json(rc.error), "skipped": rc.skipped,
                        "resumed_at": rc.resumed_at} for rc in r.recoveries],
        "stages": {"lexer": not any(e.kind == "lexer" for e in r.errors),
                   "parser": not any(e.kind == "parser" for e in r.errors),
                   "semantic": None if c.semantic is None else c.semantic.ok},
        "scopes": None, "tac": None, "run": None,
        "elses": [{"else": {"line": e.owner.else_line, "col": e.owner.else_col},
                   "owner": {"line": e.owner.line, "col": e.owner.col}, "path": e.path,
                   "alternatives": [{"line": a.line, "col": a.col} for a in e.alternatives]}
                  for e in else_owners(r.program)],
    }
    if c.semantic is not None:
        out["scopes"] = [{
            "id": env.id, "depth": env.depth, "line": env.line,
            "parent": None if env.parent is None else env.parent.id,
            "symbols": [{"name": s.name, "type": s.type, "line": s.line, "col": s.col,
                         "unique": s.unique} for s in env.table.values()],
        } for env in c.semantic.tables.scopes]
    if c.ok:
        out["tac"] = [{"text": str(q), "op": q.op, "arg1": q.arg1, "arg2": q.arg2,
                       "result": q.result, "label": q.op == "label"} for q in c.code]
        res = c.run(trace_limit=2000)
        out["run"] = {"output": res.output, "error": err_json(res.error) if res.error else None,
                      "steps": res.steps, "memory": res.memory,
                      "trace": [{"pc": st.pc, "instruction": st.instruction,
                                 "changed": st.changed, "output": st.output}
                                for st in res.trace]}
    return out


# ----------------------------------------------------------------------------- Chapter 2

class TranslateRequest(BaseModel):
    text: str = Field(max_length=500)
    notation: str = "infix"


@app.post("/api/translate")
def translate(req: TranslateRequest) -> dict:
    if req.notation not in tr.SCHEMES:
        raise HTTPException(400, "notation must be infix, postfix or prefix")
    try:
        t = tr.translate(req.text, req.notation)
    except CompileError as e:
        return err(e)
    return {"infix": t.infix, "postfix": t.postfix, "prefix": t.prefix,
            "value": None if t.value is None else str(t.value), "value_note": t.value_note,
            "tree": tree(t.tree), "scheme": tr.SCHEMES[req.notation],
            "trace": [{"depth": s.depth, "action": s.action, "output": s.output}
                      for s in t.trace]}


class TextRequest(BaseModel):
    text: str = Field(max_length=200)


@app.post("/api/roman")
def roman(req: TextRequest) -> dict:
    try:
        if req.text.strip().isdigit():
            result, node = tr.int_to_roman(req.text)
            scheme = tr.INT_TO_ROMAN_SCHEME
        else:
            result, node = tr.roman_to_int(req.text)
            scheme = tr.ROMAN_GRAMMAR
    except CompileError as e:
        return err(e)
    return {"result": str(result), "tree": tree(node), "scheme": scheme}


class CheckRequest(BaseModel):
    grammar: str
    text: str = Field(default="", max_length=200)
    table: int | None = Field(default=None, ge=1, le=10)


@app.post("/api/check")
def check(req: CheckRequest) -> dict:
    if req.grammar == "div3":
        out: dict = {"grammar": tr.DIV3_GRAMMAR}
        node = tr.div3_tree(req.text)
        out["member"] = node is not None
        out["tree"] = tree(node)
        bits = req.text
        out["value"] = int(bits, 2) if bits and set(bits) <= {"0", "1"} else None
        if req.table:
            rows = tr.div3_table(req.table)
            out["rows"] = [{"string": r["string"], "value": r["value"],
                            "member": r["in L(G)"], "divisible": r["divisible by 3"]}
                           for r in rows]
        return out
    try:
        if req.grammar == "brackets":
            return {"grammar": tr.BRACKETS_GRAMMAR, "tree": tree(tr.brackets_tree(req.text))}
        if req.grammar in ("left", "right"):
            return {"grammar": tr.LIST_GRAMMARS[req.grammar],
                    "tree": tree(tr.comma_list_tree(req.text, req.grammar))}
    except CompileError as e:
        return err(e)
    raise HTTPException(400, "grammar must be div3, brackets, left or right")


class ExprRequest(BaseModel):
    expr: str = Field(max_length=500)


@app.post("/api/parsetree")
def parsetree(req: ExprRequest) -> dict:
    try:
        r = parse_expression(req.expr)
    except CompileError as e:
        return err(e)
    n = len(leftmost_sequence(r.tree))
    out = {"tokens": [t.lexeme for t in r.tokens if t.lexeme],
           "tree": tree(r.tree), "ast": tree(r.ast), "grammar": EXPR_GRAMMAR.to_text(),
           "nodes": r.tree.count(), "height": r.tree.height(), "ast_nodes": r.ast.count()}
    for order, rightmost in (("leftmost", False), ("rightmost", True)):
        out[order] = {"lines": derivation_lines(r.tree, rightmost=rightmost),
                      "trees": [tree(partial_tree(r.tree, k, rightmost), EXPR_GRAMMAR)
                                for k in range(n + 1)]}
    return out


# ----------------------------------------------------------------------------- Chapter 4

class GrammarRequest(BaseModel):
    text: str = Field(max_length=5000)


@app.post("/api/grammar/analyze")
def analyze(req: GrammarRequest) -> dict:
    try:
        g = parse_grammar(req.text)
    except CompileError as e:
        return err(e)
    sets = first_follow(g)
    table = build_ll1(g, sets)
    rec = tf.left_recursive(g)
    fmt = lambda s: sort_syms(s, g)  # noqa: E731
    g_lr, steps_lr = tf.remove_left_recursion(g)
    g_im, steps_im = tf.remove_immediate_left_recursion(g)
    g_lf, steps_lf = tf.left_factor(g)
    t_lf = build_ll1(g_lf)
    return {
        "grammar": grammar_json(g),
        "left_recursive": rec,
        "first": {a: fmt(sets.first[a]) for a in g.nonterminals},
        "follow": {a: fmt(sets.follow[a]) for a in g.nonterminals},
        "nullable": {a: sets.nullable(a) for a in g.nonterminals},
        "first_passes": [{a: fmt(p[a]) for a in g.nonterminals} for p in sets.first_passes],
        "follow_passes": [{a: fmt(p[a]) for a in g.nonterminals} for p in sets.follow_passes],
        "ll1": {"columns": table.columns(),
                "rows": [{"nonterminal": a,
                          "cells": [[str(p) for p in table.entry(a, c)]
                                    for c in table.columns()]} for a in g.nonterminals],
                "conflicts": [{"nonterminal": a, "terminal": b,
                               "productions": [str(p) for p in ps]}
                              for a, b, ps in table.conflicts]},
        "left_recursion": {"general": {"steps": steps_lr, "grammar": g_lr.to_text(),
                                       "still": list(tf.left_recursive(g_lr))},
                           "immediate": {"steps": steps_im, "grammar": g_im.to_text(),
                                         "still": list(tf.left_recursive(g_im))}},
        "left_factor": {"steps": steps_lf, "grammar": g_lf.to_text(), "changed": g_lf != g,
                        "ll1": t_lf.is_ll1,
                        "conflicts": [f"M[{a}, {b}]" for a, b, _ in t_lf.conflicts]},
    }


class DeriveRequest(BaseModel):
    text: str = Field(max_length=5000)
    input: str = Field(max_length=300)


@app.post("/api/grammar/derive")
def derive(req: DeriveRequest) -> dict:
    try:
        g = parse_grammar(req.text)
        toks = [t for t, _ in tokenize_input(g, req.input)]
    except CompileError as e:
        return err(e)
    d = dv.derive(g, toks, max_trees=10)
    trees = []
    for seq in d.sequences[:2]:
        t = dv.tree_from_leftmost(g, seq)
        trees.append({"tree": tree(t),
                      "leftmost": [dv.form_text(f) for f in dv.forms(g, seq, True)],
                      "rightmost": [dv.form_text(f) for f in
                                    dv.forms(g, dv.rightmost_sequence(t), False)]})
    return {"tokens": toks, "count": len(d.sequences), "complete": d.complete,
            "count_text": d.count_text, "explored": d.explored, "trees": trees}


DANGLING_INPUT = "if cond then if cond then other else other"


@app.get("/api/dangling/grammar")
def dangling_grammar() -> dict:
    """The two parse trees of the textbook dangling-else grammar (4.14) for one string;
    `nearest` marks the reading MiniLang (and C, Java, Yacc's shift) chooses."""
    g = parse_grammar(grammar_path("dangling_else").read_text(encoding="utf-8"))
    toks = [t for t, _ in tokenize_input(g, DANGLING_INPUT)]
    d = dv.derive(g, toks, max_trees=10)
    trees = []
    for seq in d.sequences[:2]:
        t = dv.tree_from_leftmost(g, seq)
        # the root is "if expr then stmt" (4 children) when the inner if took the else
        trees.append({"tree": tree(t), "nearest": len(t.children) == 4})
    return {"grammar": "\n".join(ln for ln in grammar_path("dangling_else").read_text(
                encoding="utf-8").splitlines() if not ln.startswith("#")),
            "input": DANGLING_INPUT, "count": len(d.sequences), "trees": trees}


class LanguageRequest(BaseModel):
    text: str = Field(max_length=5000)
    max_len: int = Field(default=4, ge=0, le=8)


@app.post("/api/grammar/language")
def language(req: LanguageRequest) -> dict:
    try:
        g = parse_grammar(req.text)
    except CompileError as e:
        return err(e)
    lang = dv.language(g, req.max_len)
    return {"strings": [" ".join(s) or EPS for s in lang.strings], "complete": lang.complete}


class TopDownRequest(BaseModel):
    text: str = Field(max_length=5000)
    method: str = "ll1"
    input: str = Field(max_length=300)
    use_transformed: bool = True


@app.post("/api/topdown")
def topdown(req: TopDownRequest) -> dict:
    if req.method not in td.METHODS:
        raise HTTPException(400, "method must be backtrack, predictive or ll1")
    try:
        g = parse_grammar(req.text)
    except CompileError as e:
        return err(e)
    refusal = td.check(g, req.method)
    out: dict = {"refusal": None}
    if refusal:
        out["refusal"] = {"reason": refusal.reason,
                          "suggestion": refusal.suggestion.to_text()
                          if refusal.suggestion else None,
                          "suggestion_ok": refusal.suggestion_ok}
        if refusal.suggestion is None or not refusal.suggestion_ok or not req.use_transformed:
            return out
        g = refusal.suggestion
    try:
        tokens = tokenize_input(g, req.input)
    except CompileError as e:
        out.update(err(e))
        return out
    run = td.run_method(g, req.method, tokens)
    table = build_ll1(g)
    steps = []
    for s in run.steps:
        hit = None
        if s.kind in ("expand", "call") and s.active is not None:
            sym = node_at(s.tree, s.active).symbol
            la = tokens[s.pos][0] if s.pos < len(tokens) else END
            hit = [sym, la]
        steps.append({"action": s.action, "kind": s.kind, "depth": s.depth,
                      "input": input_text(tokens, s.pos), "stack": s.stack,
                      "active": list(s.active) if s.active is not None else None,
                      "tree": tree(s.tree, g), "hit": hit})
    out.update({
        "grammar": grammar_json(g),
        "accepted": run.accepted, "error": err_json(run.error) if run.error else None,
        "steps": steps,
        "ll1": None if req.method == "backtrack" else {
            "columns": table.columns(),
            "rows": [{"nonterminal": a,
                      "cells": [[str(p) for p in table.entry(a, c)] for c in table.columns()]}
                     for a in g.nonterminals]},
    })
    return out


@app.post("/api/topdown/compare")
def topdown_compare(req: TopDownRequest) -> list[dict]:
    try:
        g = parse_grammar(req.text)
    except CompileError:
        return []
    refusal = td.check(g, "ll1")
    if refusal and refusal.suggestion is not None and refusal.suggestion_ok \
            and req.use_transformed:
        g = refusal.suggestion
    rows = []
    for m, label in td.METHODS.items():
        r = td.check(g, m)
        if r:
            rows.append({"method": label, "result": "cannot run", "steps": None,
                         "why": r.reason})
            continue
        try:
            tokens = tokenize_input(g, req.input)
        except CompileError as e:
            rows.append({"method": label, "result": "input error", "steps": None,
                         "why": e.message})
            continue
        res = td.run_method(g, m, tokens)
        rows.append({"method": label, "result": "accepted" if res.accepted else "rejected",
                     "steps": len(res.steps), "why": ""})
    return rows


class BottomUpRequest(BaseModel):
    text: str = Field(max_length=5000)
    method: str = "slr"
    input: str = Field(default="", max_length=300)


@app.post("/api/bottomup")
def bottomup(req: BottomUpRequest) -> dict:
    if req.method not in bu.METHODS:
        raise HTTPException(400, "method must be slr, clr or lalr")
    try:
        g = parse_grammar(req.text)
    except CompileError as e:
        return err(e)
    t = bu.table(g, req.method)
    out: dict = {
        "grammar": grammar_json(g), "precedence": g.precedence_text(),
        "productions": [str(p) for p in t.grammar.productions],
        "states": t.states, "merged_from": t.merged_from,
        "transitions": [{"from": i, "symbol": x, "to": j} for (i, x), j in t.transitions.items()],
        "table": {"terminals": t.terminals, "nonterminals": t.nonterminals,
                  "rows": [{"state": i,
                            "action": [str(t.action[(i, a)]) if (i, a) in t.action else ""
                                       for a in t.terminals],
                            "goto": [t.goto.get((i, n)) for n in t.nonterminals]}
                           for i in range(len(t.states))]},
        "conflicts": [{"state": c.state, "symbol": c.symbol, "kind": c.kind,
                       "candidates": [str(a) for a in c.candidates],
                       "chosen": str(c.chosen) if c.chosen else None, "reason": c.reason,
                       "by_precedence": c.by_precedence, "from_merge": c.from_merge}
                      for c in t.conflicts],
        "compare": [{"method": bu.METHODS[c.method], "states": c.states,
                     "conflicts": c.conflicts, "by_default": c.by_default,
                     "by_precedence": c.by_precedence, "from_merge": c.from_merge,
                     "in_class": c.in_class} for c in bu.compare(g)],
        "run": None,
    }
    if not req.input.strip():
        return out
    try:
        tokens = tokenize_input(g, req.input)
    except CompileError as e:
        out.update(err(e))
        return out
    from minilang.grammar.lr_parser import lr_parse
    r = lr_parse(t, tokens)
    out["run"] = {
        "accepted": r.accepted, "error": err_json(r.error) if r.error else None,
        "forms": r.forms if r.accepted else [],
        "steps": [{"states": s.states, "symbols": s.symbols, "input": s.input,
                   "action": s.action, "kind": s.kind,
                   "handle": list(s.handle) if s.handle else None,
                   "forest": tree(Node("", s.forest))} for s in r.steps],
    }
    return out


class CalcRequest(BaseModel):
    text: str = Field(max_length=20_000)
    trace: bool = True


@app.post("/api/calc")
def calc(req: CalcRequest) -> dict:
    from yacc_calc.calc import Calculator

    c = Calculator()
    results, trace = c.run(req.text, trace=req.trace)
    return {
        "lines": [{"line": r.line, "text": r.text, "values": r.values, "recovered": r.recovered,
                   "messages": [{"line": m.line, "col": m.col, "message": m.message,
                                 "kind": m.kind} for m in r.messages]} for r in results],
        "variables": {k: (str(v) if isinstance(v, int) else f"{v:.10g}")
                      for k, v in c.variables.items()},
        "trace": [{"state": s.state, "stack": s.stack, "action": s.action}
                  for s in trace[:3000]],
        "trace_total": len(trace),
    }


@app.get("/api/calc/spec")
def calc_spec() -> dict:
    from yacc_calc.calc import grammar_text, lalr_report, yacc_spec

    return {"spec": yacc_spec(), "grammar": grammar_text(), "report": lalr_report()}


# ----------------------------------------------------------------------------- frontend

if DIST.exists():
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        """Single-page app: real files from dist/, every other path gets index.html."""
        f = (DIST / path).resolve()
        if path and f.is_file() and DIST.resolve() in f.parents:
            return FileResponse(f)
        return FileResponse(DIST / "index.html")
