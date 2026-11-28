"""Phase 7: the PLY desk calculator (Yacc, 4.9)."""

import pytest

from minilang.cli import main
from yacc_calc import Calculator, grammar_text, lalr_report, yacc_spec


def values(text: str) -> list[str]:
    results, _ = Calculator().run(text)
    return [v for r in results for v in r.values]


@pytest.mark.parametrize("text, out", [
    ("1 + 2 * 3", ["7"]),
    ("(1 + 2) * 3", ["9"]),
    ("10 - 4 - 3", ["3"]),                 # %left
    ("2 ^ 3 ^ 2", ["512"]),                # %right
    ("-2 ^ 2", ["-4"]),                    # ^ binds tighter than unary minus
    ("- 3 * 2", ["-6"]),
    ("7 % 3; 10 / 4; 9 / 3", ["1", "2.5", "3"]),
    ("1.5 * 2", ["3"]),
    ("sqrt(16) + abs(-3) + int(2.9)", ["9"]),
    ("x = 4\ny = x * x\ny - x", ["x = 4", "y = 16", "12"]),
])
def test_values(text, out):
    assert values(text) == out


def test_error_token_recovers_and_continues():
    """A syntax error skips to the end of its line; the next lines still run."""
    results, _ = Calculator().run("x = 1\nx + * 2\ny = = 3\nx + 1")
    by_line = {r.line: r for r in results}
    assert by_line[1].values == ["x = 1"] and by_line[4].values == ["2"]
    for n, col in ((2, 5), (3, 5)):
        assert by_line[n].recovered and by_line[n].values == []
        assert [(m.kind, m.col) for m in by_line[n].messages] == [("syntax", col)]
    assert "unexpected '*'" in by_line[2].messages[0].message


def test_lexical_and_runtime_errors():
    results, _ = Calculator().run("1 $ 2\nz + 1\n5 / 0\nfoo(1)\nsqrt(-1)")
    kinds = [[m.kind for m in r.messages] for r in results]
    assert kinds[0][0] == "lexer"
    assert kinds[1:] == [["runtime"], ["runtime"], ["runtime"], ["runtime"]]
    assert "'z' has no value" in results[1].messages[0].message
    assert results[2].messages[0].message == "division by zero"


def test_trace_shows_panic_mode():
    _, trace = Calculator().run("1 + * 2\n3", trace=True)
    actions = [s.action for s in trace]
    assert actions[0] == "shift, go to 9"
    assert any(a.startswith("syntax error") for a in actions)
    assert any(a.startswith("pop a state") for a in actions)
    assert "discard input TIMES('*')" in actions and "discard input NUMBER(2)" in actions
    assert any("reduce by line → error NEWLINE" in a for a in actions)
    assert actions[-1] == "accept"


def test_spec_grammar_and_report():
    spec = yacc_spec()
    assert "%left PLUS MINUS" in spec and "%right POWER" in spec
    assert "| error NEWLINE" in spec and "MINUS expr %prec UMINUS" in spec
    assert "line → error NEWLINE" in grammar_text()
    report = lalr_report()
    assert "state 0" in report.lower()


def test_sessions_are_separate():
    a, b = Calculator(), Calculator()
    a.run("v = 1")
    assert b.run("v")[0][0].messages[0].kind == "runtime"
    assert a.run("v + 1")[0][0].values == ["2"]


def test_cli(capsys, tmp_path):
    f = tmp_path / "prog.txt"
    f.write_text("x = 6\nx * 7\n")
    assert main(["calc", str(f)]) == 0
    assert capsys.readouterr().out == "x = 6\n42\n"
    assert main(["calc", "-e", "1 + * 2"]) == 1
    assert "unexpected '*'" in capsys.readouterr().err
    assert main(["calc", "--spec"]) == 0
    assert "%%" in capsys.readouterr().out
    assert main(["calc", "-e", "1+2", "--trace"]) == 0
    assert "Action" in capsys.readouterr().err
