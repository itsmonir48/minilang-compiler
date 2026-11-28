"""Interactive MiniLang (Phase 8)."""

from minilang.repl import Repl


def session(*lines: str) -> tuple[Repl, list[str]]:
    r = Repl()
    return r, [r.feed(line) for line in lines]


def test_statements_blocks_and_expressions():
    r, out = session("int n; int f;", "n = 5; f = 1;", "while (n > 1) {", "  f = f * n;",
                     "  n = n - 1;", "}", "f", "f * 2", "print(f);")
    assert out[2:5] == ["", "", ""] and r.pending == []        # a block waits for its '}'
    assert out[6:] == ["120", "240", "120"]
    assert "print(f * 2)" not in r.program                      # expressions are not kept


def test_errors_are_not_kept():
    r, out = session("int a;", "b = 1;", "a +* 2", "a / 0", "a = 3;", "a")
    assert out[1].startswith("semantic error") and "(not kept)" in out[1]
    assert out[2] == "parser error: col 4: expected an operand (a name, a number or '('), found '*'"
    assert out[3] == "runtime error: division by zero"
    assert out[5] == "3" and "b = 1" not in r.program


def test_commands():
    r, out = session("int k; float g; g = 2.5; k = g;", ":vars", ":tokens a <= 10", ":tac",
                     ":ast", ":reset", ":program", ":nope")
    assert out[0].startswith("warning: float value assigned to int 'k'")
    assert "k          int    2" in out[1]
    assert out[2] == "<id, a>  <relop, <=>  <num, 10>"
    assert "t1 = (int) g" in out[3] and "Program" in out[4]
    assert out[6] == "(empty)" and out[7].startswith("unknown command")
