"""Bottom-up parsing visualizer (4.5–4.8).

One LR driver (lr_parser.py) with three tables:
    slr    SLR(1): LR(0) automaton, reduce on FOLLOW            (lr0.py)
    clr    canonical LR(1): items carry a lookahead              (lr1.py)
    lalr   LALR(1): canonical LR(1) states with equal cores merged (lr1.py)

The parse tree grows from the leaves up: every reduce makes the handle the children of
a new node. The reductions, read backwards, are a rightmost derivation.
"""

from dataclasses import dataclass

from minilang.grammar.grammar import Grammar
from minilang.grammar.lr0 import slr_table
from minilang.grammar.lr1 import clr_table, lalr_table
from minilang.grammar.lr_parser import LRRun, LRTable, lr_parse

METHODS = {"slr": "SLR(1)", "clr": "Canonical LR(1)", "lalr": "LALR(1)"}
_BUILDERS = {"slr": slr_table, "clr": clr_table, "lalr": lalr_table}


def table(g: Grammar, method: str) -> LRTable:
    if method not in _BUILDERS:
        raise ValueError(f"method must be one of {', '.join(METHODS)}")
    return _BUILDERS[method](g)


def parse(g: Grammar, method: str, tokens: list[tuple[str, int]]) -> tuple[LRTable, LRRun]:
    t = table(g, method)
    return t, lr_parse(t, tokens)


@dataclass
class Comparison:
    method: str
    states: int
    conflicts: int              # every multiply-defined cell
    by_default: int             # settled only by a default rule (shift / first production)
    by_precedence: int
    from_merge: int             # LALR: reduce/reduce conflicts created by merging

    @property
    def in_class(self) -> bool:
        """The grammar is SLR / LR(1) / LALR: the table has no conflicts at all."""
        return self.conflicts == 0


def compare(g: Grammar) -> list[Comparison]:
    rows = []
    for m in METHODS:
        t = table(g, m)
        rows.append(Comparison(m, len(t.states), len(t.conflicts), len(t.default_conflicts),
                               len(t.conflicts) - len(t.default_conflicts),
                               sum(c.from_merge for c in t.conflicts)))
    return rows
