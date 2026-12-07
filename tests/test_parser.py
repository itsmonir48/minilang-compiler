"""MiniLang parser and AST (Phase 4)."""

import random
from pathlib import Path

import pytest

from minilang.ast_nodes import (Assign, BinOp, Block, Decl, Id, If, Num, Print, Program,
                                UnOp, While, render, walk)
from minilang.cli import main
from minilang.parser import parse

EXAMPLES = Path(__file__).parent.parent / "examples"


def expr_of(src: str):
    """The expression of `x = <src>;`."""
    r = parse(f"x = {src};")
    assert r.ok, r.errors
    return r.program.stmts[0].expr


def sexp(n) -> str:
    """Compact form of an expression: (op a b)."""
    if isinstance(n, Id):
        return n.name
    if isinstance(n, Num):
        return repr(n.value)
    if isinstance(n, UnOp):
        return f"({n.op} {sexp(n.operand)})"
    return f"({n.op} {sexp(n.left)} {sexp(n.right)})"


# ---------------------------------------------------------------- expressions

@pytest.mark.parametrize("src, tree", [
    ("1 - 2 - 3", "(- (- 1 2) 3)"),                       # left-associative
    ("a + b * c", "(+ a (* b c))"),                        # * before +
    ("(a + b) * c", "(* (+ a b) c)"),
    ("a / b / c", "(/ (/ a b) c)"),
    ("-a * b", "(* (- a) b)"),                             # unary binds tightest
    ("- -a", "(- (- a))"),
    ("!a && b", "(&& (! a) b)"),
    ("a || b && c", "(|| a (&& b c))"),                    # && before ||
    ("a < b == c < d", "(== (< a b) (< c d))"),            # relational before equality
    ("a + 1 >= b * 2", "(>= (+ a 1) (* b 2))"),
    ("a == b != c", "(!= (== a b) c)"),
    ("1.5 * 2", "(* 1.5 2)"),
])
def test_expressions(src, tree):
    assert sexp(expr_of(src)) == tree


def test_number_kinds():
    e = expr_of("2 + 2.5")
    assert isinstance(e.left.value, int) and e.right.is_real


# ---------------------------------------------------------------- statements

def test_statements():
    r = parse("int a, b; float f;\na = 1;\nwhile (a < 3) { a = a + 1; }\nprint(a);")
    assert r.ok
    d1, d2, asg, loop, pr = r.program.stmts
    assert isinstance(d1, Decl) and d1.type == "int" and [n.name for n in d1.names] == ["a", "b"]
    assert isinstance(d2, Decl) and d2.type == "float"
    assert isinstance(asg, Assign) and asg.target.name == "a" and (asg.line, asg.col) == (2, 1)
    assert isinstance(loop, While) and isinstance(loop.body, Block) and loop.line == 3
    assert isinstance(pr, Print)


def test_dangling_else_binds_to_nearest_if():
    r = parse("if (a) if (b) x = 1; else x = 2;")
    outer = r.program.stmts[0]
    assert isinstance(outer, If) and outer.else_ is None
    assert isinstance(outer.then, If) and outer.then.else_ is not None


def test_braces_give_the_else_to_the_outer_if():
    r = parse("if (a) { if (b) x = 1; } else x = 2;")
    outer = r.program.stmts[0]
    assert isinstance(outer, If) and outer.else_ is not None
    assert isinstance(outer.then, Block) and outer.then.stmts[0].else_ is None


def test_dangling_else_example():
    r = parse((EXAMPLES / "dangling_else.mini").read_text())
    ifs = [s for s in r.program.stmts if isinstance(s, If)]
    # cases 1 and 2: the else is on the inner if; case 3: braces move it to the outer if
    assert [i.else_ is None for i in ifs[:3]] == [True, True, False]
    assert ifs[0].then.else_ is not None and ifs[1].then.else_ is not None
    assert isinstance(ifs[2].then, Block) and ifs[2].then.stmts[0].else_ is None


def test_nested_blocks_and_positions():
    r = parse("{\n  { x = 1; }\n}")
    outer = r.program.stmts[0]
    inner = outer.stmts[0]
    assert isinstance(inner, Block) and (inner.line, inner.col) == (2, 3)
    assert all(n.line > 0 for n in walk(r.program) if not isinstance(n, Program))


def test_examples_parse_without_errors():
    for name in ("factorial", "scopes", "semantic_errors", "dangling_else"):
        r = parse((EXAMPLES / f"{name}.mini").read_text())
        assert r.ok, (name, [e.message for e in r.errors])


def test_ast_golden(golden):
    r = parse((EXAMPLES / "factorial.mini").read_text())
    golden("ast_factorial", render(r.program) + "\n")


# ---------------------------------------------------------------- errors and recovery

def test_parser_errors_example():
    """The example has 3 syntax errors; panic mode finds all of them in one run."""
    r = parse((EXAMPLES / "parser_errors.mini").read_text())
    assert [(e.kind, e.line, e.col) for e in r.errors] == [
        ("parser", 3, 10), ("parser", 4, 14), ("parser", 5, 19)]
    assert "expected ';'" in r.errors[0].message
    assert "expected ')'" in r.errors[1].message
    assert "expected an operand" in r.errors[2].message
    assert [rc.skipped for rc in r.recoveries] == [["n", "=", "2", ";"], [], [";"]]
    # parsing went on: the statements after the errors are in the tree
    assert isinstance(r.program.stmts[-1], Print)


@pytest.mark.parametrize("src, part", [
    ("}", "'}' without a matching '{'"),
    ("{ x = 1;", "expected '}' to close the block opened at line 1, column 1"),
    ("else x = 1;", "'else' without a matching 'if'"),
    ("x == 1;", "use '=' for assignment"),
    ("int ;", "expected a variable name"),
    ("print(1)", "expected ';' after print(...)"),
    ("x = a < b < c;", "cannot be chained"),
    ("int a, b c;", "expected ';' or ','"),
    ("if x > 1 x = 2;", "expected '(' after 'if'"),
    ("while (1) ", "expected a statement, found end of input"),
])
def test_error_messages(src, part):
    r = parse(src)
    assert r.errors and part in r.errors[0].message


def test_recovery_continues_after_each_error():
    r = parse("x = ;\ny = 2;\nz = * 3;\nprint(y);")
    assert [e.line for e in r.errors] == [1, 3]
    kinds = [type(s).__name__ for s in r.program.stmts]
    assert kinds == ["Assign", "Print"]          # y = 2; and print(y); survived


def test_lexical_and_syntax_errors_together():
    r = parse((EXAMPLES / "lexer_errors.mini").read_text())
    kinds = {e.kind for e in r.errors}
    assert kinds == {"lexer", "parser"}
    lines = [e.line for e in r.errors]
    assert lines == sorted(lines)


def test_random_input_never_crashes():
    """Panic mode always makes progress: any token soup ends with a result."""
    pieces = ["int", "float", "x", "y", "1", "2.5", "if", "else", "while", "print", "(", ")",
              "{", "}", ";", ",", "=", "==", "<", "+", "-", "*", "/", "&&", "||", "!"]
    rng = random.Random(412)
    for _ in range(400):
        src = " ".join(rng.choice(pieces) for _ in range(rng.randint(0, 25)))
        r = parse(src)
        assert isinstance(r.program, Program)
        assert len(r.errors) <= len(r.tokens)


# ---------------------------------------------------------------- CLI

def test_cli_ast(capsys):
    assert main(["ast", str(EXAMPLES / "factorial.mini")]) == 0
    assert "While" in capsys.readouterr().out
    assert main(["ast", str(EXAMPLES / "parser_errors.mini"), "--recovery"]) == 1
    captured = capsys.readouterr()
    assert "3 error(s)" in captured.err and "resumed at while" in captured.out
