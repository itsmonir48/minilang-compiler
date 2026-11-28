"""Three-address code generation (2.8, 6.2, 6.6).

Instructions are quadruples (op, arg1, arg2, result):

    x = y               ("=",      y,    "",  x)
    t1 = a + b          ("+",      a,    b,   t1)     also - * /
    t2 = minus a        ("minus",  a,    "",  t2)
    t3 = (float) a      ("float",  a,    "",  t3)     also (int): type conversion
    L1:                 ("label",  "",   "",  L1)
    goto L1             ("goto",   "",   "",  L1)
    if a < b goto L1    ("if <",   a,    b,   L1)     also <= > >= == !=
    if x goto L1        ("if",     x,    "",  L1)
    print x             ("print",  x,    "",  "")

Temporaries are t1, t2, ...; labels L1, L2, ...; variables use the unique names of the
symbol table (x, x.1 for a shadowing x).

Boolean expressions are compiled into jumps (6.6.3): for B with labels B.true and
B.false,
    B1 && B2   B1 jumps to a new label M when true, to B.false when false; M: B2
    B1 || B2   B1 jumps to B.true when true, to M when false; M: B2
    !B1        swap B.true and B.false
So && and || short-circuit: the right operand is not evaluated when the left one
decides. Where a boolean is needed as a value (print(a < b)), the jumps set a
temporary to 1 or 0.
"""

from dataclasses import dataclass

from minilang.ast_nodes import (AstNode, Assign, BinOp, Block, Decl, Id, If, Num, Print,
                                Program, UnOp, While)
from minilang.semantic import SemanticResult

RELOPS = {"<", "<=", ">", ">=", "==", "!="}
ARITH = {"+", "-", "*", "/"}


@dataclass(frozen=True)
class Quad:
    op: str
    arg1: str = ""
    arg2: str = ""
    result: str = ""
    line: int = 0          # source position, for runtime errors
    col: int = 0

    def __str__(self) -> str:
        op, a, b, r = self.op, self.arg1, self.arg2, self.result
        if op == "label":
            return f"{r}:"
        if op == "goto":
            return f"goto {r}"
        if op == "if":
            return f"if {a} goto {r}"
        if op.startswith("if "):
            return f"if {a} {op[3:]} {b} goto {r}"
        if op == "print":
            return f"print {a}"
        if op == "=":
            return f"{r} = {a}"
        if op == "minus":
            return f"{r} = minus {a}"
        if op in ("int", "float"):
            return f"{r} = ({op}) {a}"
        return f"{r} = {a} {op} {b}"


class Generator:
    def __init__(self, sem: SemanticResult):
        self.sem = sem
        self.code: list[Quad] = []
        self.temps = 0
        self.labels = 0

    # ------------------------------------------------------------------ helpers
    def temp(self) -> str:
        self.temps += 1
        return f"t{self.temps}"

    def label(self) -> str:
        self.labels += 1
        return f"L{self.labels}"

    def emit(self, op: str, a: str = "", b: str = "", r: str = "", node: AstNode | None = None):
        self.code.append(Quad(op, a, b, r, node.line if node else 0, node.col if node else 0))

    def place(self, lab: str) -> None:
        self.emit("label", r=lab)

    def type_of(self, node: AstNode) -> str:
        return self.sem.type_of.get(id(node), "int")

    def name(self, node: Id) -> str:
        sym = self.sem.symbol_of.get(id(node))
        return sym.unique if sym is not None else node.name

    # ------------------------------------------------------------------ statements
    def stmt(self, node: AstNode) -> None:
        if isinstance(node, Program) or isinstance(node, Block):
            for s in node.stmts:
                self.stmt(s)
        elif isinstance(node, Decl):
            zero = "0.0" if node.type == "float" else "0"
            for n in node.names:                      # every variable starts at zero
                self.emit("=", zero, r=self.name(n), node=n)
        elif isinstance(node, Assign):
            value = self.expr(node.expr)
            sym = self.sem.symbol_of.get(id(node.target))
            target_type = sym.type if sym else "int"
            if target_type != self.type_of(node.expr):          # int ↔ float conversion
                t = self.temp()
                self.emit(target_type, value, r=t, node=node)
                value = t
            self.emit("=", value, r=self.name(node.target), node=node)
        elif isinstance(node, If):
            t_lab, f_lab = self.label(), self.label()
            self.cond(node.cond, t_lab, f_lab)
            self.place(t_lab)
            self.stmt(node.then)
            if node.else_ is None:
                self.place(f_lab)
            else:
                end = self.label()
                self.emit("goto", r=end)
                self.place(f_lab)
                self.stmt(node.else_)
                self.place(end)
        elif isinstance(node, While):
            begin, body, done = self.label(), self.label(), self.label()
            self.place(begin)
            self.cond(node.cond, body, done)
            self.place(body)
            self.stmt(node.body)
            self.emit("goto", r=begin)
            self.place(done)
        elif isinstance(node, Print):
            self.emit("print", self.expr(node.expr), node=node)

    # ------------------------------------------------------------------ expressions
    def expr(self, node: AstNode) -> str:
        """Code for the value of an expression; returns the operand that holds it."""
        if isinstance(node, Num):
            return repr(node.value)
        if isinstance(node, Id):
            return self.name(node)
        if isinstance(node, UnOp) and node.op == "-":
            a = self.expr(node.operand)
            t = self.temp()
            self.emit("minus", a, r=t, node=node)
            return t
        if isinstance(node, BinOp) and node.op in ARITH:
            a = self.expr(node.left)
            b = self.expr(node.right)
            t = self.temp()
            self.emit(node.op, a, b, t, node=node)
            return t
        # a comparison, &&, || or ! used as a value: jump code sets t to 1 or 0
        t, t_lab, f_lab, end = self.temp(), self.label(), self.label(), self.label()
        self.cond(node, t_lab, f_lab)
        self.place(t_lab)
        self.emit("=", "1", r=t)
        self.emit("goto", r=end)
        self.place(f_lab)
        self.emit("=", "0", r=t)
        self.place(end)
        return t

    def cond(self, node: AstNode, true: str, false: str) -> None:
        """Jumping code: go to `true` if the expression is nonzero, else to `false`."""
        if isinstance(node, BinOp) and node.op in RELOPS:
            a = self.expr(node.left)
            b = self.expr(node.right)
            self.emit(f"if {node.op}", a, b, true, node=node)
            self.emit("goto", r=false)
        elif isinstance(node, BinOp) and node.op == "&&":
            mid = self.label()
            self.cond(node.left, mid, false)
            self.place(mid)
            self.cond(node.right, true, false)
        elif isinstance(node, BinOp) and node.op == "||":
            mid = self.label()
            self.cond(node.left, true, mid)
            self.place(mid)
            self.cond(node.right, true, false)
        elif isinstance(node, UnOp) and node.op == "!":
            self.cond(node.operand, false, true)
        else:
            self.emit("if", self.expr(node), r=true, node=node)
            self.emit("goto", r=false)


def generate(program: Program, sem: SemanticResult) -> list[Quad]:
    g = Generator(sem)
    g.stmt(program)
    return g.code


def listing(code: list[Quad]) -> str:
    """The code as text: labels at the left, instructions indented."""
    out = []
    for q in code:
        out.append(str(q) if q.op == "label" else f"    {q}")
    return "\n".join(out)
