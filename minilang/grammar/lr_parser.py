"""LR parsing tables and the shift-reduce driver shared by SLR, canonical LR and LALR
(4.5, 4.6.3, 4.8).

A table is built from an automaton (states, transitions) and, per state, the
(production, lookahead) pairs to reduce on:
  - a transition on a terminal a to state j   → ACTION[i, a] = shift j
  - a transition on a nonterminal A to j      → GOTO[i, A] = j
  - reduce A → β on lookahead a               → ACTION[i, a] = reduce A → β
    (reduce S' → S on $ is accept)

A cell with more than one action is a conflict. It is resolved as Yacc does (4.8):
  shift/reduce  with precedences of the production (its rightmost terminal) and of the
                lookahead token: the higher one wins; on a tie, %left reduces,
                %right shifts, %nonassoc makes the cell an error;
                without precedences: shift (this is how the dangling else is handled)
  reduce/reduce the production listed first wins
Every conflict is recorded, with how it was resolved.
"""

from dataclasses import dataclass, field

from minilang.errors import CompileError
from minilang.grammar.grammar import END, EPS, Grammar
from minilang.tree import Node


@dataclass(frozen=True)
class Action:
    kind: str                   # shift | reduce | accept
    target: int = 0             # state (shift) or production index (reduce)

    def __str__(self) -> str:
        return {"shift": f"s{self.target}", "reduce": f"r{self.target}",
                "accept": "acc"}[self.kind]


@dataclass
class Conflict:
    state: int
    symbol: str
    kind: str                   # "shift/reduce" | "reduce/reduce"
    candidates: list[Action]
    chosen: Action | None       # None: the cell became an error (%nonassoc)
    reason: str
    by_precedence: bool         # resolved by %left/%right/%nonassoc, not by a default
    from_merge: bool = False    # LALR: not in the canonical LR(1) table


@dataclass
class LRTable:
    method: str
    grammar: Grammar                              # augmented: production 0 is S' → S
    states: list[list[str]]                       # items of every state, as text
    transitions: dict[tuple[int, str], int]
    action: dict[tuple[int, str], Action]         # after conflict resolution
    goto: dict[tuple[int, str], int]
    conflicts: list[Conflict] = field(default_factory=list)
    merged_from: list[list[int]] | None = None    # LALR: canonical LR(1) states of each state

    @property
    def terminals(self) -> list[str]:
        return list(self.grammar.terminals) + [END]

    @property
    def nonterminals(self) -> list[str]:
        return self.grammar.nonterminals[1:]      # without S'

    def expected(self, state: int) -> list[str]:
        return [t for t in self.terminals if (state, t) in self.action]

    @property
    def default_conflicts(self) -> list[Conflict]:
        """Conflicts settled only by a default rule (the grammar is not of this class)."""
        return [c for c in self.conflicts if not c.by_precedence]


def production_text(g: Grammar, i: int) -> str:
    return f"{g.productions[i]}"


def _prod_precedence(g: Grammar, i: int) -> tuple[int, str] | None:
    for sym in reversed(g.productions[i].body):
        if sym in g.precedence:
            return g.precedence[sym]
    return None


def _resolve(g: Grammar, state: int, sym: str, cands: list[Action]) -> tuple[Action | None, Conflict]:
    shifts = [a for a in cands if a.kind in ("shift", "accept")]
    reduces = sorted((a for a in cands if a.kind == "reduce"), key=lambda a: a.target)
    if len(reduces) > 1:
        best = reduces[0]
        reason = (f"reduce/reduce: r{best.target} ({production_text(g, best.target)}) is listed "
                  "first, so it wins (Yacc default)")
        kind = "reduce/reduce"
        by_prec = False
        if not shifts:
            return best, Conflict(state, sym, kind, cands, best, reason, by_prec)
        reduces = [best]
    shift, red = shifts[0], reduces[0]
    pp, tp = _prod_precedence(g, red.target), g.precedence.get(sym)
    if pp is not None and tp is not None:
        if pp[0] > tp[0]:
            chosen, why = red, f"r{red.target} binds tighter than {sym!r}: reduce"
        elif tp[0] > pp[0]:
            chosen, why = shift, f"{sym!r} binds tighter than r{red.target}: shift"
        elif tp[1] == "left":
            chosen, why = red, f"same precedence and {sym!r} is %left: reduce"
        elif tp[1] == "right":
            chosen, why = shift, f"same precedence and {sym!r} is %right: shift"
        else:
            chosen, why = None, f"same precedence and {sym!r} is %nonassoc: error"
        return chosen, Conflict(state, sym, "shift/reduce", cands, chosen, why, True)
    why = "no precedence given: shift (Yacc default; this is how the dangling else is handled)"
    return shift, Conflict(state, sym, "shift/reduce", cands, shift, why, False)


def build_table(method: str, aug: Grammar, states: list[list[str]],
                transitions: dict[tuple[int, str], int],
                reductions: list[list[tuple[int, str]]]) -> LRTable:
    cells: dict[tuple[int, str], list[Action]] = {}
    goto: dict[tuple[int, str], int] = {}

    def add(key: tuple[int, str], a: Action) -> None:
        cell = cells.setdefault(key, [])
        if a not in cell:
            cell.append(a)

    for (i, sym), j in transitions.items():
        if aug.is_nonterminal(sym):
            goto[(i, sym)] = j
        else:
            add((i, sym), Action("shift", j))
    for i, reds in enumerate(reductions):
        for prod, la in reds:
            add((i, la), Action("accept") if prod == 0 else Action("reduce", prod))
    action: dict[tuple[int, str], Action] = {}
    conflicts: list[Conflict] = []
    for key in sorted(cells, key=lambda k: (k[0], (aug.terminals + [END]).index(k[1]))):
        cands = cells[key]
        if len(cands) == 1:
            action[key] = cands[0]
            continue
        chosen, conflict = _resolve(aug, key[0], key[1], cands)
        conflicts.append(conflict)
        if chosen is not None:
            action[key] = chosen
    return LRTable(method, aug, states, transitions, action, goto, conflicts)


# ---------------------------------------------------------------------------
# the driver


@dataclass
class LRStep:
    """One move. Stack, symbols and input are the configuration before the move (as in
    Fig. 4.38); the forest is the trees on the stack after it."""
    states: list[int]                # state stack
    symbols: list[str]               # grammar symbols on the stack (one fewer than states)
    input: list[str]                 # remaining input, ending with $
    action: str                      # text, e.g. "shift" or "reduce by E → E + T"
    kind: str                        # shift | reduce | accept | error
    handle: tuple[int, int] | None   # reduce: (first index, length) of the handle in `symbols`
    forest: list[Node]               # the trees on the stack after this move


@dataclass
class LRRun:
    steps: list[LRStep] = field(default_factory=list)
    accepted: bool = False
    error: CompileError | None = None
    tree: Node | None = None
    forms: list[str] = field(default_factory=list)   # right-sentential forms, last one first


def _clone(n: Node) -> Node:
    return Node(n.symbol, [_clone(c) for c in n.children], n.lexeme)


def lr_parse(t: LRTable, tokens: list[tuple[str, int]], max_steps: int = 5000) -> LRRun:
    """The LR parsing algorithm (Algorithm 4.44) with a trace of every move."""
    g = t.grammar
    run = LRRun()
    states = [0]
    nodes: list[Node] = []
    toks = tokens + [(END, tokens[-1][1] + len(tokens[-1][0]) if tokens else 1)]
    pos = 0
    run.forms.append(" ".join(tok for tok, _ in tokens) or EPS)

    while True:
        if len(run.steps) >= max_steps:
            run.error = CompileError("parser", f"stopped after {max_steps} steps")
            return run
        before = (list(states), [n.symbol for n in nodes], [tok for tok, _ in toks[pos:]])

        def log(text: str, kind: str, handle=None) -> None:
            run.steps.append(LRStep(*before, text, kind, handle, [_clone(n) for n in nodes]))

        s = states[-1]
        a, col = toks[pos]
        act = t.action.get((s, a))
        if act is None:
            expected = t.expected(s)
            found = "end of input ($)" if a == END else repr(a)
            run.error = CompileError("parser", f"unexpected {found} in state {s}; expected "
                                     f"one of: {', '.join(expected) or 'nothing'}", 1, col)
            log(f"error: ACTION[{s}, {a}] is empty", "error")
            return run
        if act.kind == "shift":
            states.append(act.target)
            nodes.append(Node(a))
            pos += 1
            log(f"shift {act.target}", "shift")
        elif act.kind == "reduce":
            p = g.productions[act.target]
            n = len(p.body)
            first = len(nodes) - n
            children = nodes[first:] if n else [Node(EPS)]
            del nodes[first:]
            del states[len(states) - n:]
            nodes.append(Node(p.head, children))
            nxt = t.goto[(states[-1], p.head)]
            states.append(nxt)
            log(f"reduce by {p}", "reduce", (first, n))
            rest = [tok for tok, _ in toks[pos:-1]]
            run.forms.append(" ".join([nd.symbol for nd in nodes] + rest))
        else:
            run.accepted = True
            run.tree = nodes[0]
            log("accept", "accept")
            run.forms.reverse()                     # now: start symbol first
            return run
