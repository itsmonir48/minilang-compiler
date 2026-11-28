"""Semantic check of a MiniLang syntax tree (2.7, 6.5).

Walks the tree once with the chained symbol tables of symtab.py and reports:

  errors    a name used or assigned but not declared in any enclosing block;
            a name declared twice in the same block
  warnings  a float value assigned to an int variable (the value is truncated)

It also works out the type of every expression:
  int op int → int; a float operand makes the result float (widening);
  comparisons, &&, || and ! give int (1 or 0).

The result maps every Id node to its Symbol and every expression to its type; the
three-address code generator uses both.
"""

from dataclasses import dataclass, field

from minilang.ast_nodes import (AstNode, Assign, BinOp, Block, Decl, Id, If, Num, Print,
                                Program, UnOp, While)
from minilang.errors import CompileError
from minilang.symtab import Symbol, SymbolTables

ARITH = {"+", "-", "*", "/"}


@dataclass
class SemanticResult:
    tables: SymbolTables
    errors: list[CompileError] = field(default_factory=list)
    warnings: list[CompileError] = field(default_factory=list)
    symbol_of: dict[int, Symbol] = field(default_factory=dict)     # id(Id node) → Symbol
    type_of: dict[int, str] = field(default_factory=dict)          # id(expr node) → type

    @property
    def ok(self) -> bool:
        return not self.errors


class Checker:
    def __init__(self) -> None:
        self.r = SemanticResult(SymbolTables())

    def error(self, node: AstNode, message: str) -> None:
        self.r.errors.append(CompileError("semantic", message, node.line, node.col))

    def warn(self, node: AstNode, message: str) -> None:
        self.r.warnings.append(CompileError("warning", message, node.line, node.col))

    # ------------------------------------------------------------------ statements
    def stmt(self, node: AstNode) -> None:
        t = self.r.tables
        if isinstance(node, Decl):
            for name in node.names:
                old = t.current.get_here(name.name)
                if old is not None:
                    self.error(name, f"{name.name!r} is already declared in this block "
                                     f"(as {old.type}, line {old.line})")
                    continue
                self.r.symbol_of[id(name)] = t.declare(name.name, node.type, name.line, name.col)
        elif isinstance(node, Assign):
            sym = self.lookup(node.target, "assigned")
            ty = self.expr(node.expr)
            if sym is not None and sym.type == "int" and ty == "float":
                self.warn(node, f"float value assigned to int {sym.name!r}: the fractional "
                                "part is dropped")
        elif isinstance(node, If):
            self.expr(node.cond)
            self.stmt(node.then)
            if node.else_ is not None:
                self.stmt(node.else_)
        elif isinstance(node, While):
            self.expr(node.cond)
            self.stmt(node.body)
        elif isinstance(node, Block):
            t.open(node.line)
            for s in node.stmts:
                self.stmt(s)
            t.close()
        elif isinstance(node, Print):
            self.expr(node.expr)
        elif isinstance(node, Program):
            for s in node.stmts:
                self.stmt(s)

    def lookup(self, node: Id, how: str) -> Symbol | None:
        sym = self.r.tables.current.get(node.name)
        if sym is None:
            self.error(node, f"{node.name!r} is {how} but not declared"
                             + (" in this block or an enclosing one"
                                if self.r.tables.current.depth else ""))
            return None
        self.r.symbol_of[id(node)] = sym
        return sym

    # ------------------------------------------------------------------ expressions
    def expr(self, node: AstNode) -> str:
        if isinstance(node, Num):
            ty = "float" if node.is_real else "int"
        elif isinstance(node, Id):
            sym = self.lookup(node, "used")
            ty = sym.type if sym is not None else "int"      # keep going after an error
        elif isinstance(node, UnOp):
            inner = self.expr(node.operand)
            ty = inner if node.op == "-" else "int"
        elif isinstance(node, BinOp):
            left, right = self.expr(node.left), self.expr(node.right)
            if node.op in ARITH:
                ty = "float" if "float" in (left, right) else "int"
            else:
                ty = "int"                                   # comparison or logic: 1 / 0
        else:
            raise TypeError(f"not an expression: {node!r}")
        self.r.type_of[id(node)] = ty
        return ty


def check(program: Program) -> SemanticResult:
    c = Checker()
    c.stmt(program)
    return c.r
