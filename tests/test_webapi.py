"""The JSON API behind the React web interface (minilang/webapi.py)."""

from pathlib import Path

import pytest

pytest.importorskip("fastapi")
pytest.importorskip("httpx")
from fastapi.testclient import TestClient  # noqa: E402

from minilang.webapi import app  # noqa: E402

client = TestClient(app)


def post(path: str, body: dict) -> dict:
    r = client.post(f"/api/{path}", json=body)
    assert r.status_code == 200, r.text
    return r.json()


def test_meta():
    info = client.get("/api/info").json()
    assert info["examples"] >= 5 and info["grammars"] >= 11
    names = {e["name"] for e in client.get("/api/examples").json()}
    assert "factorial" in names
    grammars = {g["name"]: g for g in client.get("/api/grammars").json()}
    assert grammars["expr"]["text"].startswith("E -> E + T")
    assert set(client.get("/api/diagrams").json()) == {"id", "number", "relop"}


def test_lex():
    r = post("lex", {"source": "int a;\na = 5 @ 3;", "half_size": 8})
    toks = [s["token"] for s in r["steps"]]
    assert [t["type"] for t in toks[:3]] == ["int", "id", ";"]
    assert toks[-1]["kind"] == "eof"
    assert r["steps"][1]["path"] == ["9", "10", "11"] and r["steps"][1]["diagram"] == "id"
    assert r["steps"][1]["buffer"]["lexeme"]           # the cells of 'a'
    assert r["errors"][0]["message"] == "illegal character '@'" and r["errors"][0]["col"] == 7
    big = post("lex", {"source": "int a;", "half_size": 100})
    assert "buffer" not in big["steps"][0]            # buffer only for small N


def test_strings_and_regex():
    s = post("strings", {"s": "abc"})
    assert s["prefixes"] == ["", "a", "ab", "abc"] and len(s["subsequences"]) == 8
    r = post("regex", {"name": "no_abb", "strings": ["abab", "abba"]})
    assert [x["match"] for x in r["results"]] == [True, False]
    assert client.post("/api/regex", json={"name": "nope", "strings": []}).status_code == 404


def test_translators():
    t = post("translate", {"text": "9-5+2", "notation": "infix"})
    assert (t["postfix"], t["prefix"], t["value"]) == ("9 5 - 2 +", "+ - 9 5 2", "6")
    assert t["tree"]["attrs"]["val"] == "6" and t["trace"][-1]["output"] == "9 5 - 2 +"
    e = post("translate", {"text": "a+*b", "notation": "infix"})
    assert e["error"]["col"] == 3
    assert post("roman", {"text": "MCMXCIV"})["result"] == "1994"
    assert post("roman", {"text": "2026"})["result"] == "MMXXVI"
    assert post("roman", {"text": "IIII"})["error"]["col"] == 4
    d = post("check", {"grammar": "div3", "text": "1001", "table": 4})
    assert d["member"] and d["value"] == 9 and all(r["divisible"] for r in d["rows"] if r["member"])
    assert post("check", {"grammar": "brackets", "text": "(]"})["error"]["col"] == 2
    assert post("check", {"grammar": "left", "text": "a, b"})["tree"]["attrs"]["n"] == "2"


def test_parsetree():
    p = post("parsetree", {"expr": "a+b*c"})
    assert p["ast"]["symbol"] == "+"
    assert len(p["leftmost"]["lines"]) == len(p["leftmost"]["trees"])
    assert p["leftmost"]["lines"][-1] == "id(a) + id(b) * id(c)"
    assert p["leftmost"]["trees"][1]["children"][0].get("pending")   # E + T: E not expanded
    assert post("parsetree", {"expr": "a+"})["error"]["kind"] == "parser"


def test_grammar_workbench():
    a = post("grammar/analyze", {"text": "E -> E + T | T\nT -> T * F | F\nF -> ( E ) | id"})
    assert set(a["left_recursive"]) == {"E", "T"}
    assert a["follow"]["F"] == ["+", "*", ")", "$"]
    assert len(a["ll1"]["conflicts"]) == 4
    assert "E' → + T E' | ε" in a["left_recursion"]["general"]["grammar"]
    assert post("grammar/analyze", {"text": "E E -> x"})["error"]["line"] == 1
    d = post("grammar/derive", {"text": "E -> E + E | E * E | id", "input": "id+id*id"})
    assert d["count"] == 2 and d["complete"] and len(d["trees"]) == 2
    lang = post("grammar/language", {"text": "S -> ( S ) S | eps", "max_len": 4})
    assert lang["strings"] == ["ε", "( )", "( ( ) )", "( ) ( )"]


def test_topdown():
    expr = "E -> E + T | T\nT -> id"
    r = post("topdown", {"text": expr, "method": "ll1", "input": "id+id"})
    assert r["refusal"]["suggestion_ok"] and r["accepted"]
    assert r["steps"][0]["stack"] == ["$", "E"] and r["steps"][-1]["kind"] == "accept"
    r = post("topdown", {"text": expr, "method": "ll1", "input": "id+id", "use_transformed": False})
    assert "steps" not in r
    bt = post("topdown", {"text": "S -> c A d\nA -> a b | a", "method": "backtrack", "input": "cd"})
    assert bt["accepted"] is False and bt["error"]["col"] == 2
    # the comparison uses the left-factored grammar (A -> a A'), so every method can run
    rows = post("topdown/compare", {"text": "S -> c A d\nA -> a b | a", "input": "cad"})
    assert [x["result"] for x in rows] == ["accepted", "accepted", "accepted"]
    rows = post("topdown/compare", {"text": "S -> i E t S | i E t S e S | a\nE -> b",
                                    "input": "ibta"})
    assert [x["result"] for x in rows] == ["accepted", "cannot run", "cannot run"]


def test_compile():
    ok = post("compile", {"source": "int n;\nn = 1 + 2 * 3;\nprint(n);"})
    assert ok["errors"] == [] and ok["statements"] == 3
    assert ok["ast"]["symbol"] == "Program" and ok["ast"]["children"][1]["symbol"] == "Assign ="
    bad = post("compile", {"source": "fact = 1 n = 2;\nprint(fact);"})
    assert bad["errors"][0]["line"] == 1 and bad["recoveries"][0]["skipped"] == ["n", "=", "2", ";"]


def test_compile_backend():
    r = post("compile", {"source": (Path(__file__).parent.parent / "examples" / "scopes.mini").read_text()})
    assert r["run"]["output"] == ["3", "2", "1.25", "1", "7"] and r["run"]["error"] is None
    assert [s["unique"] for s in r["scopes"][1]["symbols"]] == ["x.1"]
    assert r["tac"][0]["text"] == "x = 0" and r["stages"]["semantic"] is True
    bad = post("compile", {"source": "int a; float a; b = 1;"})
    assert [e["kind"] for e in bad["errors"]] == ["semantic", "semantic"]
    assert bad["tac"] is None and bad["run"] is None
    crash = post("compile", {"source": "int x; x = 1 / 0;"})
    assert crash["run"]["error"]["message"] == "division by zero"


def test_bottomup():
    r = post("bottomup", {"text": "E -> E + T | T\nT -> T * F | F\nF -> ( E ) | id",
                          "method": "slr", "input": "id*id+id"})
    assert len(r["states"]) == 12 and r["conflicts"] == []
    assert r["table"]["rows"][0]["action"][r["table"]["terminals"].index("id")] == "s5"
    assert r["run"]["accepted"] and len(r["run"]["steps"]) == 14
    assert r["run"]["steps"][2]["handle"] == [0, 1] and r["run"]["forms"][0] == "E"
    assert r["run"]["steps"][-1]["forest"]["children"][0]["symbol"] == "E"
    c = post("bottomup", {"text": "S -> L = R | R\nL -> * R | id\nR -> L", "method": "slr"})
    assert c["conflicts"][0]["symbol"] == "=" and c["run"] is None
    assert [x["states"] for x in c["compare"]] == [10, 14, 10]
    assert post("bottomup", {"text": "E E -> x", "method": "slr"})["error"]["line"] == 1


def test_calc():
    r = post("calc", {"text": "x = 2 ^ 5\nx + * 1\nx / 4"})
    assert [l["values"] for l in r["lines"]] == [["x = 32"], [], ["8"]]
    assert r["lines"][1]["recovered"] and r["variables"] == {"x": "32"}
    assert r["trace"][-1]["action"] == "accept"
    spec = client.get("/api/calc/spec").json()
    assert "%%" in spec["spec"] and spec["report"]


def test_dangling_else():
    r = post("compile", {"source": "int a, b;\nif (a)\n  if (b) print(1);\n  else print(2);"})
    assert r["elses"] == [{"else": {"line": 4, "col": 3}, "owner": {"line": 3, "col": 3},
                           "path": [1, 1], "alternatives": [{"line": 2, "col": 1}]}]
    g = client.get("/api/dangling/grammar").json()
    assert g["count"] == 2 and sorted(t["nearest"] for t in g["trees"]) == [False, True]
