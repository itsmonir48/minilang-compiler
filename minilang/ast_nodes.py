"""Abstract syntax tree of MiniLang (2.8).

Every node keeps the line and column where it starts, so later phases (the semantic
check, the interpreter) can report errors at the right place.

`to_tree()` turns an AST into a minilang.tree.Node, which the ASCII printer, the
Graphviz export and the web interface all draw.
"""

from dataclasses import dataclass, field

from minilang.tree import Node


@dataclass
class AstNode:
    line: int = field(default=0, kw_only=True)
    col: int = field(default=0, kw_only=True)

    def label(self) -> str:
        return type(self).__name__

    def children(self) -> list["AstNode"]:
        return []


# ----------------------------------------------------------------------------- expressions

@dataclass
class Id(AstNode):
    name: str

    def label(self) -> str:
        return self.name


@dataclass
class Num(AstNode):
    value: int | float

    @property
    def is_real(self) -> bool:
        return isinstance(self.value, float)

    def label(self) -> str:
        return repr(self.value)


@dataclass
class BinOp(AstNode):
    """Arithmetic + - * /, relational < <= > >= == !=, logical && ||."""
    op: str
    left: AstNode
    right: AstNode

    def label(self) -> str:
        return self.op

    def children(self) -> list[AstNode]:
        return [self.left, self.right]


@dataclass
class UnOp(AstNode):
    """Unary minus '-' and logical not '!'."""
    op: str
    operand: AstNode

    def label(self) -> str:
        return self.op

    def children(self) -> list[AstNode]:
        return [self.operand]


# ----------------------------------------------------------------------------- statements

@dataclass
class Decl(AstNode):
    type: str                      # "int" | "float"
    names: list[Id]

    def label(self) -> str:
        return f"Decl {self.type}"

    def children(self) -> list[AstNode]:
        return list(self.names)


@dataclass
class Assign(AstNode):
    target: Id
    expr: AstNode

    def label(self) -> str:
        return "Assign ="

    def children(self) -> list[AstNode]:
        return [self.target, self.expr]


@dataclass
class If(AstNode):
    cond: AstNode
    then: AstNode
    else_: AstNode | None = None
    # where the `else` keyword is (0 when there is none); not part of the tree's shape
    else_line: int = field(default=0, kw_only=True, compare=False)
    else_col: int = field(default=0, kw_only=True, compare=False)

    def label(self) -> str:
        return "If-Else" if self.else_ is not None else "If"

    def children(self) -> list[AstNode]:
        return [self.cond, self.then] + ([self.else_] if self.else_ is not None else [])


@dataclass
class While(AstNode):
    cond: AstNode
    body: AstNode

    def children(self) -> list[AstNode]:
        return [self.cond, self.body]


@dataclass
class Block(AstNode):
    stmts: list[AstNode]

    def children(self) -> list[AstNode]:
        return list(self.stmts)


@dataclass
class Print(AstNode):
    expr: AstNode

    def children(self) -> list[AstNode]:
        return [self.expr]


@dataclass
class Program(AstNode):
    stmts: list[AstNode]

    def children(self) -> list[AstNode]:
        return list(self.stmts)


# ----------------------------------------------------------------------------- printing

EXPRESSIONS = (Id, Num, BinOp, UnOp)


def to_tree(node: AstNode) -> Node:
    """The AST as a generic tree. Leaves (names and numbers) keep their kind as symbol
    and their text as lexeme, e.g. id (x), num (5)."""
    if isinstance(node, Id):
        return Node("id", lexeme=node.name, attrs={"pos": f"{node.line}:{node.col}"})
    if isinstance(node, Num):
        return Node("real" if node.is_real else "num", lexeme=repr(node.value),
                    attrs={"pos": f"{node.line}:{node.col}"})
    return Node(node.label(), [to_tree(c) for c in node.children()],
                attrs={"pos": f"{node.line}:{node.col}"})


def render(node: AstNode, positions: bool = False) -> str:
    """ASCII drawing of the AST (positions: show line:col of every node)."""
    from minilang.tree import render_ascii

    return render_ascii(to_tree(node), attrs=positions)


def walk(node: AstNode):
    """Every node of the tree, parents before children."""
    yield node
    for c in node.children():
        yield from walk(c)
