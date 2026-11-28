"""LR(0) items, CLOSURE, GOTO, the canonical collection and the SLR table (4.6).

An item (p, d) is production p of the augmented grammar with the dot before body
position d, e.g. E → E · + T. States are numbered in the order they are found
(breadth first; within a state, symbols in the order they appear after a dot), which
gives the numbering of the textbook figures (I0 … I11 for the expression grammar 4.1).
"""

from minilang.grammar.first_follow import first_follow
from minilang.grammar.grammar import Grammar
from minilang.grammar.lr_parser import LRTable, build_table

Item = tuple[int, int]


def item_text(g: Grammar, item: Item) -> str:
    p = g.productions[item[0]]
    body = list(p.body)
    body.insert(item[1], "·")
    return f"{p.head} → {' '.join(body)}"


def next_symbol(g: Grammar, item: Item) -> str | None:
    p = g.productions[item[0]]
    return p.body[item[1]] if item[1] < len(p.body) else None


def closure(g: Grammar, items: list[Item]) -> list[Item]:
    """CLOSURE(I) (Fig. 4.32): add B → · γ for every item A → α · B β."""
    out = list(items)
    seen = set(out)
    i = 0
    while i < len(out):
        b = next_symbol(g, out[i])
        i += 1
        if b is not None and g.is_nonterminal(b):
            for k, p in enumerate(g.productions):
                if p.head == b and (k, 0) not in seen:
                    seen.add((k, 0))
                    out.append((k, 0))
    return out


def goto(g: Grammar, items: list[Item], x: str) -> list[Item]:
    """GOTO(I, X): move the dot over X, then take the closure."""
    return closure(g, [(p, d + 1) for p, d in items if next_symbol(g, (p, d)) == x])


def symbols_after_dot(g: Grammar, items) -> list[str]:
    out: list[str] = []
    for it in items:
        x = next_symbol(g, it)
        if x is not None and x not in out:
            out.append(x)
    return out


def canonical_lr0(aug: Grammar) -> tuple[list[list[Item]], dict[tuple[int, str], int]]:
    """The canonical collection of sets of LR(0) items (Fig. 4.33)."""
    states = [closure(aug, [(0, 0)])]
    index = {frozenset(states[0]): 0}
    transitions: dict[tuple[int, str], int] = {}
    i = 0
    while i < len(states):
        for x in symbols_after_dot(aug, states[i]):
            nxt = goto(aug, states[i], x)
            key = frozenset(nxt)
            if key not in index:
                index[key] = len(states)
                states.append(nxt)
            transitions[(i, x)] = index[key]
        i += 1
    return states, transitions


def slr_table(g: Grammar) -> LRTable:
    """SLR table (Algorithm 4.46): reduce A → α on every terminal in FOLLOW(A)."""
    aug = g.augmented()
    states, transitions = canonical_lr0(aug)
    follow = first_follow(aug).follow
    reductions = []
    for items in states:
        reds = []
        for p, d in items:
            if d == len(aug.productions[p].body):
                head = aug.productions[p].head
                reds += [(p, a) for a in aug.terminals + ["$"] if a in follow[head]]
        reductions.append(reds)
    texts = [[item_text(aug, it) for it in items] for items in states]
    return build_table("slr", aug, texts, transitions, reductions)
