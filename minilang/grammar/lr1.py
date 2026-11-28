"""LR(1) items, the canonical LR(1) table, and LALR by merging (4.7).

An LR(1) item [A → α · β, a] carries a lookahead terminal a: A → αβ may be reduced
only when the next input symbol is a.

LALR (4.7.4): states of the canonical LR(1) collection with the same core (the same
LR(0) items) are merged and their lookaheads joined. This gives as many states as the
LR(0) / SLR automaton. Merging can create reduce/reduce conflicts (never new
shift/reduce ones); those are marked.
"""

from minilang.grammar.first_follow import first_follow, first_of_seq
from minilang.grammar.grammar import END, EPS, Grammar
from minilang.grammar.lr0 import item_text, next_symbol
from minilang.grammar.lr_parser import LRTable, build_table

Item1 = tuple[int, int, str]          # (production, dot, lookahead)


def closure1(g: Grammar, items: list[Item1], first: dict[str, set[str]]) -> list[Item1]:
    """CLOSURE for LR(1) items (Fig. 4.40): for [A → α · B β, a] add [B → · γ, b] for
    every b in FIRST(β a)."""
    out = list(items)
    seen = set(out)
    i = 0
    while i < len(out):
        p, d, a = out[i]
        i += 1
        b = next_symbol(g, (p, d))
        if b is None or not g.is_nonterminal(b):
            continue
        beta = g.productions[p].body[d + 1:]
        las = first_of_seq(list(beta) + [a], first) - {EPS}
        for k, prod in enumerate(g.productions):
            if prod.head != b:
                continue
            for la in sorted(las, key=lambda s: (s == END, s)):
                it = (k, 0, la)
                if it not in seen:
                    seen.add(it)
                    out.append(it)
    return out


def goto1(g: Grammar, items: list[Item1], x: str, first) -> list[Item1]:
    return closure1(g, [(p, d + 1, a) for p, d, a in items if next_symbol(g, (p, d)) == x],
                    first)


def canonical_lr1(aug: Grammar):
    first = first_follow(aug).first
    states = [closure1(aug, [(0, 0, END)], first)]
    index = {frozenset(states[0]): 0}
    transitions: dict[tuple[int, str], int] = {}
    i = 0
    while i < len(states):
        order: list[str] = []
        for p, d, _ in states[i]:
            x = next_symbol(aug, (p, d))
            if x is not None and x not in order:
                order.append(x)
        for x in order:
            nxt = goto1(aug, states[i], x, first)
            key = frozenset(nxt)
            if key not in index:
                index[key] = len(states)
                states.append(nxt)
            transitions[(i, x)] = index[key]
        i += 1
    return states, transitions


def _texts(aug: Grammar, items: list[Item1]) -> list[str]:
    """[A → α · β, a/b] with the lookaheads of one core joined, in item order."""
    order: list[tuple[int, int]] = []
    las: dict[tuple[int, int], list[str]] = {}
    for p, d, a in items:
        if (p, d) not in las:
            order.append((p, d))
            las[(p, d)] = []
        if a not in las[(p, d)]:
            las[(p, d)].append(a)
    return [f"[{item_text(aug, c)}, {'/'.join(las[c])}]" for c in order]


def _reductions(aug: Grammar, items: list[Item1]) -> list[tuple[int, str]]:
    return [(p, a) for p, d, a in items if d == len(aug.productions[p].body)]


def clr_table(g: Grammar) -> LRTable:
    """Canonical LR(1) table (Algorithm 4.56)."""
    aug = g.augmented()
    states, transitions = canonical_lr1(aug)
    return build_table("clr", aug, [_texts(aug, s) for s in states], transitions,
                       [_reductions(aug, s) for s in states])


def lalr_table(g: Grammar) -> LRTable:
    """LALR table (Algorithm 4.59): merge canonical LR(1) states with the same core."""
    aug = g.augmented()
    states, transitions = canonical_lr1(aug)
    core_of = [frozenset((p, d) for p, d, _ in s) for s in states]
    merged_index: dict[frozenset, int] = {}
    group: list[int] = []
    for c in core_of:
        if c not in merged_index:
            merged_index[c] = len(merged_index)
        group.append(merged_index[c])
    merged: list[list[Item1]] = [[] for _ in merged_index]
    members: list[list[int]] = [[] for _ in merged_index]
    for i, s in enumerate(states):
        members[group[i]].append(i)
        for it in s:
            if it not in merged[group[i]]:
                merged[group[i]].append(it)
    trans = {(group[i], x): group[j] for (i, x), j in transitions.items()}
    table = build_table("lalr", aug, [_texts(aug, s) for s in merged], trans,
                        [_reductions(aug, s) for s in merged])
    table.merged_from = members
    clr_rr = {(group[c.state], c.symbol) for c in
              build_table("clr", aug, [], transitions,
                          [_reductions(aug, s) for s in states]).conflicts
              if c.kind == "reduce/reduce"}
    for c in table.conflicts:
        if c.kind == "reduce/reduce" and (c.state, c.symbol) not in clr_rr:
            c.from_merge = True
    return table
