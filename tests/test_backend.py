"""Phase 5: symbol tables, semantic check, three-address code, interpreter."""

import random
from pathlib import Path

import pytest

from minilang.cli import main
from minilang.compiler import compile_source
from minilang.symtab import SymbolTables
from minilang.tac import listing

EXAMPLES = Path(__file__).parent.parent / "examples"


def run(src: str, **kw) -> list[str]:
    c = compile_source(src)
    assert c.ok, [e.message for e in c.errors]
    r = c.run(**kw)
    assert r.ok, r.error
    return r.output


# ---------------------------------------------------------------- symbol tables

def test_chained_lookup_and_unique_names():
    t = SymbolTables()
    t.declare("x", "int", 1, 1)
    t.open(2)
    assert t.current.get("x").type == "int"            # found in the enclosing scope
    inner = t.declare("x", "float", 3, 1)
    assert t.current.get("x") is inner and inner.unique == "x.1"
    t.close()
    assert t.current.get("x").unique == "x"            # the inner x is gone
    assert [s.unique for s in t.all_symbols()] == ["x", "x.1"]


# ---------------------------------------------------------------- semantic check

def test_semantic_errors_example():
    """3 errors and 1 warning, as the example file says."""
    c = compile_source((EXAMPLES / "semantic_errors.mini").read_text())
    assert [(e.line, e.kind) for e in c.errors] == [(3, "semantic"), (4, "semantic"), (9, "semantic")]
    assert "already declared" in c.errors[0].message
    assert "'b' is assigned but not declared" in c.errors[1].message
    assert "'c'" in c.errors[2].message
    assert [(w.line, w.kind) for w in c.warnings] == [(11, "warning")]
    assert c.code == []                                 # no code for a wrong program


@pytest.mark.parametrize("src, part", [
    ("print(y);", "'y' is used but not declared"),
    ("int a, a;", "already declared"),
    ("{ int q; } q = 1;", "'q' is assigned but not declared"),
    ("{ { z = 1; } }", "in this block or an enclosing one"),
])
def test_semantic_messages(src, part):
    c = compile_source(src)
    assert c.errors and part in c.errors[0].message


def test_types():
    c = compile_source("int i; float f; f = i + 1.5; i = 2 * 3; print(i < f && !i);")
    assert c.ok
    sem = c.semantic
    types = sorted(set(sem.type_of.values()))
    assert types == ["float", "int"]


def test_syntax_errors_stop_before_semantics():
    c = compile_source("x = ;")
    assert c.semantic is None and c.errors[0].kind == "parser"


# ---------------------------------------------------------------- three-address code

def test_tac_golden(golden):
    c = compile_source((EXAMPLES / "factorial.mini").read_text())
    golden("tac_factorial", listing(c.code) + "\n")


def test_tac_shapes():
    code = [str(q) for q in compile_source("int a; float f; f = a * 2;").code]
    assert code == ["a = 0", "f = 0.0", "t1 = a * 2", "t2 = (float) t1", "f = t2"]
    code = [str(q) for q in compile_source("int a; a = -a;").code]
    assert code[-2:] == ["t1 = minus a", "a = t1"]
    code = [str(q) for q in compile_source("int x; { int x; x = 1; } x = 2;").code]
    assert code == ["x = 0", "x.1 = 0", "x.1 = 1", "x = 2"]


def test_short_circuit_jumps():
    """a && b: when a is false the code for b is jumped over."""
    code = [str(q) for q in compile_source("int a, b; if (a > 0 && b > 0) print(1);").code]
    assert code[2:] == ["if a > 0 goto L3", "goto L2", "L3:", "if b > 0 goto L1", "goto L2",
                        "L1:", "print 1", "L2:"]


# ---------------------------------------------------------------- interpreter

@pytest.mark.parametrize("name", sorted(p.stem for p in EXAMPLES.glob("*.expected")))
def test_examples_print_the_expected_output(name):
    src = (EXAMPLES / f"{name}.mini").read_text()
    expected = (EXAMPLES / f"{name}.expected").read_text().split()
    assert run(src) == expected


@pytest.mark.parametrize("src, out", [
    ("print(7 / 2); print(-7 / 2); print(7 / -2);", ["3", "-3", "-3"]),   # C truncation
    ("print(7.0 / 2); print(1 + 0.5);", ["3.5", "1.5"]),
    ("int i; i = 2.9; print(i); i = -2.9; print(i);", ["2", "-2"]),     # float → int
    ("float f; f = 2; print(f);", ["2.0"]),
    ("print(1 < 2); print(2 < 1); print(!0); print(!5);", ["1", "0", "1", "0"]),
    ("print(1 || 1 / 0); print(0 && 1 / 0);", ["1", "0"]),              # short circuit
    ("int i, s; i = 1; s = 0; while (i <= 10) { s = s + i; i = i + 1; } print(s);", ["55"]),
    ("int x; x = 1; if (x) if (0) print(1); else print(2);", ["2"]),     # dangling else
])
def test_programs(src, out):
    assert run(src) == out


def test_runtime_errors():
    c = compile_source("int x;\nx = 0;\nprint(5 / x);")
    r = c.run()
    assert r.error.kind == "runtime" and r.error.message == "division by zero"
    assert (r.error.line, r.error.col) == (3, 9)
    r = compile_source("while (1) { }").run(step_limit=1000)
    assert "stopped after 1000 steps" in r.error.message


def c_div(a: int, b: int) -> int:
    q = abs(a) // abs(b)
    return q if (a >= 0) == (b >= 0) else -q


def random_expr(rng: random.Random, depth: int) -> tuple[str, int]:
    """A random int expression and its value with C rules (None if it divides by 0)."""
    if depth == 0 or rng.random() < 0.25:
        v = rng.randint(0, 20)
        return str(v), v
    op = rng.choice("+-*/<!&|")
    a, va = random_expr(rng, depth - 1)
    b, vb = random_expr(rng, depth - 1)
    if va is None or vb is None:
        return f"({a} + {b})", None
    if op == "!":
        return f"(!{a})", int(va == 0)
    if op == "&":
        return f"({a} && {b})", int(va != 0 and vb != 0)
    if op == "|":
        return f"({a} || {b})", int(va != 0 or vb != 0)
    if op == "<":
        return f"({a} < {b})", int(va < vb)
    if op == "/":
        return f"({a} / {b})", None if vb == 0 else c_div(va, vb)
    return f"({a} {op} {b})", {"+": va + vb, "-": va - vb, "*": va * vb}[op]


def test_random_expressions_match_c_semantics():
    rng = random.Random(412)
    checked = 0
    for _ in range(300):
        src, value = random_expr(rng, 4)
        if value is None:
            continue
        assert run(f"print({src});") == [str(value)], src
        checked += 1
    assert checked > 150


# ---------------------------------------------------------------- CLI

def test_cli(capsys):
    assert main(["run", str(EXAMPLES / "factorial.mini")]) == 0
    assert capsys.readouterr().out == "120\n"
    assert main(["run", str(EXAMPLES / "semantic_errors.mini")]) == 1
    assert "3 error(s)" in capsys.readouterr().err
    assert main(["semantic", str(EXAMPLES / "scopes.mini")]) == 0
    assert "x.1" in capsys.readouterr().out
    assert main(["tac", str(EXAMPLES / "factorial.mini"), "--quads"]) == 0
    assert "result" in capsys.readouterr().out
    assert main(["run", str(EXAMPLES / "factorial.mini"), "--trace", "5"]) == 0
    assert "Instruction" in capsys.readouterr().err
