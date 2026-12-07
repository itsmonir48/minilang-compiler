"""Dangling else: which if gets each else, and which other ifs the grammar allows."""

from pathlib import Path

from minilang.cli import main
from minilang.compiler import compile_source
from minilang.dangling import else_owners, report
from minilang.parser import parse

EXAMPLE = Path(__file__).parent.parent / "examples" / "dangling_else.mini"


def owners(src):
    return [((e.owner.else_line, e.owner.else_col), (e.owner.line, e.owner.col),
             [(a.line, a.col) for a in e.alternatives]) for e in else_owners(parse(src).program)]


def test_nested_if_without_braces_is_dangling():
    src = "if (a)\n  if (b) x = 1;\n  else x = 2;"
    assert owners(src) == [((3, 3), (2, 3), [(1, 1)])]


def test_braces_leave_only_one_reading():
    src = "if (a) {\n  if (b) x = 1;\n} else x = 2;"
    assert owners(src) == [((3, 3), (1, 1), [])]


def test_three_ifs_and_while_body():
    src = "if (a) if (b) while (c) if (d) x = 1; else x = 2;"
    [(_, owner, alts)] = owners(src)
    assert owner == (1, 25) and alts == [(1, 1), (1, 8)]


def test_else_if_chain_and_full_if_else():
    # the chain: every else has only one possible if
    assert all(not alts for *_, alts in owners("if (a) x=1; else if (b) x=2; else x=3;"))
    # if (a) if (b) S else S else S: both else are forced
    assert all(not alts for *_, alts in owners("if (a) if (b) x=1; else x=2; else x=3;"))
    # an open if before an else-if chain can still take the last else
    [_, (_, owner, alts)] = owners("if (a) if (b) x=1; else if (c) x=2; else x=3;")
    assert owner == (1, 25) and alts == [(1, 1)]


def test_paths_point_at_the_owner_in_the_tree():
    p = parse("int a;\nif (a) if (a) print(1); else print(2);").program
    [e] = else_owners(p)
    node = p
    for i in e.path:
        node = node.children()[i]
    assert node is e.owner


def test_outputs_differ_with_braces():
    plain = "int a, b; a = 0; b = 0;\nif (a) if (b) print(1); else print(2);"
    braced = "int a, b; a = 0; b = 0;\nif (a) { if (b) print(1); } else print(2);"
    assert compile_source(plain).run().output == []
    assert compile_source(braced).run().output == ["2"]


def test_report_and_cli(capsys):
    text = report(parse(EXAMPLE.read_text()).program)
    assert "7 else, 2 of them dangling" in text
    assert main(["dangling", str(EXAMPLE)]) == 0
    out = capsys.readouterr().out
    assert "else at line 20, col 5 -> if at line 19, col 5 (the nearest one" in out
    assert out.rstrip().endswith("output:\n  2\n  4\n  5\n  6")
