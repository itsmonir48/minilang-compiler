"""Dangling else (4.3.2, 4.8.2): which `if` gets each `else`.

In  `if (a) if (b) S1 else S2`  the grammar allows two readings: the else can belong to
the inner if or to the outer one. MiniLang uses the usual rule, the same as C and Java:
an else belongs to the nearest `if` that has no else yet. The parser does this in
`Parser.if_stmt` by taking the else as soon as it sees it; an LR parser does the same
by preferring shift on its shift/reduce conflict. Braces end the inner if, so they move
the else to the outer one.

`else_owners(program)` lists, for every else, the if that got it (the owner) and the
other ifs the grammar would also allow (the alternatives). An else with alternatives is
a real dangling else; with none, only one reading exists (for example, thanks to braces).

An outer if is an alternative when its then-part ends with the owner, with no brace in
between: the else then directly follows that then-part as well. "Ends with" follows the
last statement of an if (its else-part, or its then-part if there is no else) and the
body of a while; a block stops it, because the else comes after the `}`.
"""

from dataclasses import dataclass, field

from minilang.ast_nodes import AstNode, Block, If, Program, While


@dataclass
class ElseOwner:
    owner: If                               # the if that got the else
    path: list[int]                         # child indices from the root to the owner
    alternatives: list[If] = field(default_factory=list)   # other ifs it could belong to

    @property
    def dangling(self) -> bool:
        return bool(self.alternatives)


def else_owners(program: Program) -> list[ElseOwner]:
    """Every else in source order, with its owner and the alternative owners."""
    out: list[ElseOwner] = []

    def visit(node: AstNode, path: list[int], open_ifs: list[If]) -> None:
        if isinstance(node, If):
            if node.else_ is not None:
                out.append(ElseOwner(node, path, list(open_ifs)))
                # the then-part is followed by this else, so nothing inside it can take a
                # later else; the else-part ends this if, so the open ifs stay open
                visit(node.then, path + [1], [])
                visit(node.else_, path + [2], open_ifs)
            else:
                visit(node.then, path + [1], open_ifs + [node])
        elif isinstance(node, While):
            visit(node.body, path + [1], open_ifs)
        elif isinstance(node, (Block, Program)):
            for i, s in enumerate(node.stmts):
                visit(s, path + [i], [])

    visit(program, [], [])
    out.sort(key=lambda e: (e.owner.else_line, e.owner.else_col))
    return out


def _at(node: AstNode) -> str:
    return f"line {node.line}, col {node.col}"


def describe(e: ElseOwner) -> str:
    """One sentence about one else."""
    o = e.owner
    text = f"else at line {o.else_line}, col {o.else_col} -> if at {_at(o)}"
    if not e.dangling:
        return text + " (the only if it can belong to)"
    others = ", ".join(f"the if at {_at(a)}" for a in e.alternatives)
    return text + f" (the nearest one; the grammar would also allow {others})"


def report(program: Program) -> str:
    """Text report of every else, for the CLI."""
    owners = else_owners(program)
    if not owners:
        return "no else in this program"
    n = sum(e.dangling for e in owners)
    lines = [describe(e) for e in owners]
    lines.append(f"{len(owners)} else, {n} of them dangling (resolved: nearest if wins)")
    return "\n".join(lines)
