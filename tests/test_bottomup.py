"""Phase 6: LR(0) items, SLR, canonical LR(1), LALR, the LR driver, precedence."""

import random

import pytest

from minilang.cli import main
from minilang.grammar import bottomup as bu
from minilang.grammar import derivation as dv
from minilang.grammar.grammar import Grammar, load_grammar, tokenize_input
from minilang.grammar.lr_parser import lr_parse
from minilang.tree import render_ascii


def toks(g, s):
    return tokenize_input(g, s)


# ---------------------------------------------------------------- LR(0) and SLR (4.6)

def test_lr0_collection_of_the_expression_grammar():
    """Fig. 4.31: twelve sets of items, I0 as in the textbook."""
    t = bu.table(load_grammar("expr"), "slr")
    assert len(t.states) == 12
    assert t.states[0] == ["E' → · E", "E → · E + T", "E → · T", "T → · T * F", "T → · F",
                           "F → · ( E )", "F → · id"]
    assert t.states[1] == ["E' → E ·", "E → E · + T"]
    assert {x: j for (i, x), j in t.transitions.items() if i == 0} == {
        "E": 1, "T": 2, "F": 3, "(": 4, "id": 5}


def test_slr_table_fig_4_37():
    t = bu.table(load_grammar("expr"), "slr")
    got = {(i, a): str(act) for (i, a), act in t.action.items()}
    expected = {
        (0, "id"): "s5", (0, "("): "s4",
        (1, "+"): "s6", (1, "$"): "acc",
        (2, "+"): "r2", (2, "*"): "s7", (2, ")"): "r2", (2, "$"): "r2",
        (3, "+"): "r4", (3, "*"): "r4", (3, ")"): "r4", (3, "$"): "r4",
        (4, "id"): "s5", (4, "("): "s4",
        (5, "+"): "r6", (5, "*"): "r6", (5, ")"): "r6", (5, "$"): "r6",
        (6, "id"): "s5", (6, "("): "s4",
        (7, "id"): "s5", (7, "("): "s4",
        (8, "+"): "s6", (8, ")"): "s11",
        (9, "+"): "r1", (9, "*"): "s7", (9, ")"): "r1", (9, "$"): "r1",
        (10, "+"): "r3", (10, "*"): "r3", (10, ")"): "r3", (10, "$"): "r3",
        (11, "+"): "r5", (11, "*"): "r5", (11, ")"): "r5", (11, "$"): "r5",
    }
    assert got == expected
    assert t.goto == {(0, "E"): 1, (0, "T"): 2, (0, "F"): 3, (4, "E"): 8, (4, "T"): 2,
                      (4, "F"): 3, (6, "T"): 9, (6, "F"): 3, (7, "F"): 10}
    assert t.conflicts == []


def test_trace_fig_4_38(golden):
    g = load_grammar("expr")
    t, run = bu.parse(g, "slr", toks(g, "id*id+id"))
    assert run.accepted
    assert [" ".join(map(str, s.states)) for s in run.steps] == [
        "0", "0 5", "0 3", "0 2", "0 2 7", "0 2 7 5", "0 2 7 10", "0 2", "0 1", "0 1 6",
        "0 1 6 5", "0 1 6 3", "0 1 6 9", "0 1"]
    rows = []
    for s in run.steps:
        syms = list(s.symbols)
        if s.handle and s.handle[1]:
            a, n = s.handle
            syms[a], syms[a + n - 1] = "[" + syms[a], syms[a + n - 1] + "]"
        rows.append(f"{' '.join(map(str, s.states)):<10}{' '.join(syms):<12}"
                    f"{' '.join(s.input):>16}   {s.action}")
    golden("lr_slr_id*id+id", "\n".join(rows) + "\n\n" + render_ascii(run.tree) + "\n")


def test_rightmost_derivation_in_reverse():
    g = load_grammar("expr")
    _, run = bu.parse(g, "slr", toks(g, "id*id+id"))
    assert run.forms[0] == "E" and run.forms[-1] == "id * id + id"
    # the same forms as the rightmost derivation of the tree, from derivation.py
    seq = dv.rightmost_sequence(dv.tree_from_leftmost(g, dv.derive(g, ["id", "*", "id", "+", "id"]).sequences[0]))
    assert run.forms == [dv.form_text(f) for f in dv.forms(g, seq, leftmost=False)]


def test_syntax_error_lists_expected_tokens():
    g = load_grammar("expr")
    _, run = bu.parse(g, "lalr", toks(g, "id+*id"))
    assert not run.accepted and run.error.col == 4
    assert "expected one of: (, id" in run.error.message
    _, run = bu.parse(g, "slr", toks(g, "(id"))
    assert "end of input" in run.error.message


# ---------------------------------------------------------------- LR(1) and LALR (4.7)

def test_grammar_4_49_slr_conflict_but_lalr_and_lr1_fine():
    g = load_grammar("lr_l_eq_r")
    slr = bu.table(g, "slr")
    assert len(slr.states) == 10
    assert [(c.state, c.symbol, c.kind) for c in slr.conflicts] == [(2, "=", "shift/reduce")]
    assert sorted(str(a) for a in slr.conflicts[0].candidates) == ["r5", "s6"]
    clr, lalr = bu.table(g, "clr"), bu.table(g, "lalr")
    assert (len(clr.states), len(clr.conflicts)) == (14, 0)
    assert (len(lalr.states), len(lalr.conflicts)) == (10, 0)
    for m in bu.METHODS:
        assert bu.parse(g, m, toks(g, "*id=id"))[1].accepted


def test_grammar_4_55_states_and_merging():
    g = load_grammar("lr1_cc")
    clr, lalr = bu.table(g, "clr"), bu.table(g, "lalr")
    assert len(clr.states) == 10 and len(lalr.states) == 7
    assert lalr.merged_from == [[0], [1], [2], [3, 6], [4, 7], [5], [8, 9]]
    assert "[C → c · C, c/d/$]" in lalr.states[3]
    assert [c.method for c in bu.compare(g) if c.in_class] == ["slr", "clr", "lalr"]


def test_lalr_merge_creates_reduce_reduce_conflict():
    """LR(1) but not LALR(1): merging [A → c·, d/e] and [B → c·, d/e] clashes (4.7.4)."""
    g = Grammar.parse("S -> a A d | b B d | a B e | b A e\nA -> c\nB -> c")
    assert bu.table(g, "clr").conflicts == []
    lalr = bu.table(g, "lalr")
    assert lalr.conflicts and all(c.kind == "reduce/reduce" and c.from_merge
                                  for c in lalr.conflicts)


# ---------------------------------------------------------------- conflicts and precedence (4.8)

def test_ambiguous_grammar_without_precedence_has_conflicts():
    t = bu.table(load_grammar("expr_ambiguous"), "lalr")
    assert len(t.conflicts) == 4 and all(not c.by_precedence for c in t.conflicts)


def sexp(n) -> str:
    if not n.children:
        return n.symbol
    if len(n.children) == 1:
        return sexp(n.children[0])
    if n.children[0].symbol == "(":
        return sexp(n.children[1])
    return f"({sexp(n.children[0])} {n.children[1].symbol} {sexp(n.children[2])})"


@pytest.mark.parametrize("src, tree", [
    ("id+id*id", "(id + (id * id))"),
    ("id*id+id", "((id * id) + id)"),
    ("id+id+id", "((id + id) + id)"),          # %left
    ("(id+id)*id", "((id + id) * id)"),
])
def test_precedence_resolves_the_ambiguous_grammar(src, tree):
    g = load_grammar("expr_ambiguous_prec")
    for m in bu.METHODS:
        t, run = bu.parse(g, m, toks(g, src))
        assert all(c.by_precedence for c in t.conflicts)
        assert sexp(run.tree) == tree


def test_right_and_nonassoc():
    g = Grammar.parse("%right ^\nE -> E ^ E | id")
    assert sexp(bu.parse(g, "lalr", toks(g, "id^id^id"))[1].tree) == "(id ^ (id ^ id))"
    g = Grammar.parse("%nonassoc <\nE -> E < E | id")
    _, run = bu.parse(g, "lalr", toks(g, "id<id<id"))
    assert not run.accepted and run.error.col == 6


def test_dangling_else_is_resolved_by_shift():
    g = load_grammar("dangling_else")
    t, run = bu.parse(g, "lalr", toks(g, "if cond then if cond then other else other"))
    assert [(c.symbol, str(c.chosen)) for c in t.conflicts] == [("else", "s8")]
    outer = run.tree
    assert len(outer.children) == 4                       # if expr then stmt (no else)
    assert len(outer.children[3].children) == 6           # the inner if has the else


# ---------------------------------------------------------------- agreement with derivations

def test_lr_tables_accept_exactly_the_language():
    rng = random.Random(46)
    for name in ("expr", "lr_l_eq_r", "lr1_cc", "balanced", "prefix", "expr_ll1"):
        g = load_grammar(name)
        members = dv.language(g, 6).strings
        cands = list(members) + [tuple(rng.choice(g.terminals) for _ in range(rng.randint(1, 6)))
                                 for _ in range(40)]
        tables = {m: bu.table(g, m) for m in bu.METHODS}
        for s in cands:
            tokens = [(t, i + 1) for i, t in enumerate(s)]
            d = dv.derive(g, list(s))
            in_lang = bool(d.sequences)
            for m, t in tables.items():
                if t.conflicts:
                    continue                              # e.g. SLR on lr_l_eq_r
                run = lr_parse(t, tokens)
                assert run.accepted == in_lang, (name, m, s)
                if in_lang:
                    assert render_ascii(run.tree) == render_ascii(
                        dv.tree_from_leftmost(g, d.sequences[0])), (name, m, s)


# ---------------------------------------------------------------- CLI

def test_cli(capsys):
    assert main(["bottomup", "expr", "id*id+id", "--table", "--items"]) == 0
    out = capsys.readouterr().out
    assert "[T * F]" in out and "I11:" in out and "⇒rm" in out
    assert main(["bottomup", "lr_l_eq_r", "--compare"]) == 0
    assert "Canonical LR(1)" in capsys.readouterr().out
    assert main(["bottomup", "expr", "id+*id", "--method", "lalr"]) == 1
    assert main(["compare", "id+id*id"]) == 0
    assert "LL(1)" in capsys.readouterr().out
