"""Recursive-descent parser for MiniLang with panic-mode error recovery (2.4, 4.1.4, 4.4).

Grammar (ROADMAP.md, Section 2); one function per nonterminal:

    program   → stmt*
    stmt      → decl | assign ';' | if | while | block | print ';'
    decl      → type id ( ',' id )* ';'
    assign    → id '=' bool
    if        → 'if' '(' bool ')' stmt ( 'else' stmt )?
    while     → 'while' '(' bool ')' stmt
    block     → '{' stmt* '}'
    print     → 'print' '(' bool ')'
    bool      → join ( '||' join )*
    join      → equality ( '&&' equality )*
    equality  → rel ( ('=='|'!=') rel )*
    rel       → expr ( ('<'|'<='|'>'|'>=') expr )?
    expr      → term ( ('+'|'-') term )*
    term      → unary ( ('*'|'/') unary )*
    unary     → ('!'|'-') unary | factor
    factor    → '(' bool ')' | id | num | real

The `( op x )*` loops build left-associative trees, as the left-recursive grammar
E → E + T would. `else` binds to the nearest `if`, because `if` takes an `else` as soon
as it sees one.

Panic-mode recovery (4.1.4): when a statement fails, the error is recorded, tokens are
skipped up to a synchronizing token, and parsing continues, so one run finds many
errors. The synchronizing tokens are ';' (consumed: the broken statement ends there)
and the tokens that start a statement or end a block: '{', '}', int, float, if, while,
print (not consumed: the next statement starts there).
"""

from dataclasses import dataclass, field

from minilang.ast_nodes import (AstNode, Assign, BinOp, Block, Decl, Id, If, Num, Print,
                                Program, UnOp, While)
from minilang.errors import CompileError
from minilang.lexer import Lexer
from minilang.tokens import RELOP_TEXT, Token, TokenType as T

# tokens where panic mode stops without consuming them
SYNC_STOP = {T.LBRACE, T.RBRACE, T.INT, T.FLOAT, T.IF, T.WHILE, T.PRINT}
STMT_START = {T.INT, T.FLOAT, T.ID, T.IF, T.WHILE, T.LBRACE, T.PRINT}
EQUALITY = {"EQ", "NE"}
RELATIONAL = {"LT", "LE", "GT", "GE"}


@dataclass
class Recovery:
    """One panic-mode recovery: the error, the tokens skipped, where parsing resumed."""
    error: CompileError
    skipped: list[str]
    resumed_at: str          # lexeme of the token where parsing went on ("end of input")


@dataclass
class ParseResult:
    program: Program
    errors: list[CompileError]            # lexical and syntax errors, in source order
    tokens: list[Token]
    recoveries: list[Recovery] = field(default_factory=list)

    @property
    def ok(self) -> bool:
        return not self.errors


class _Fail(Exception):
    """A syntax error inside a statement; caught by the statement loop."""

    def __init__(self, error: CompileError):
        super().__init__(error.message)
        self.error = error


def _show(tok: Token) -> str:
    return "end of input" if tok.type is T.EOF else repr(tok.lexeme)


class Parser:
    def __init__(self, tokens: list[Token]):
        self.toks = tokens
        self.i = 0
        self.errors: list[CompileError] = []
        self.recoveries: list[Recovery] = []

    # ------------------------------------------------------------------ helpers
    @property
    def look(self) -> Token:
        return self.toks[self.i]

    def at(self, *types: T) -> bool:
        return self.look.type in types

    def advance(self) -> Token:
        tok = self.look
        if tok.type is not T.EOF:
            self.i += 1
        return tok

    def fail(self, message: str, tok: Token | None = None) -> _Fail:
        tok = tok or self.look
        return _Fail(CompileError("parser", message, tok.line, tok.col))

    def expect(self, ttype: T, what: str) -> Token:
        if self.look.type is not ttype:
            raise self.fail(f"expected {what}, found {_show(self.look)}")
        return self.advance()

    def synchronize(self, error: CompileError, start: int) -> None:
        """Panic mode: skip to a synchronizing token (see the module docstring)."""
        skipped: list[str] = []
        while not self.at(T.EOF):
            if self.at(T.SEMI):
                skipped.append(self.advance().lexeme)
                break
            if self.look.type in SYNC_STOP and (self.i > start or skipped):
                break
            skipped.append(self.advance().lexeme)
        if self.i == start and not self.at(T.EOF):    # always make progress
            skipped.append(self.advance().lexeme)
        self.recoveries.append(Recovery(error, skipped, _show(self.look).strip("'")))

    # ------------------------------------------------------------------ statements
    def program(self) -> Program:
        first = self.look
        stmts = self.stmt_list(top_level=True)
        return Program(stmts, line=first.line, col=first.col)

    def stmt_list(self, top_level: bool) -> list[AstNode]:
        stmts: list[AstNode] = []
        while not self.at(T.EOF) and not (self.at(T.RBRACE) and not top_level):
            start = self.i
            try:
                if top_level and self.at(T.RBRACE):
                    raise self.fail("'}' without a matching '{'")
                stmts.append(self.stmt())
            except _Fail as f:
                self.errors.append(f.error)
                self.synchronize(f.error, start)
        return stmts

    def stmt(self) -> AstNode:
        tok = self.look
        if self.at(T.INT, T.FLOAT):
            return self.decl()
        if self.at(T.ID):
            node = self.assign()
            self.expect(T.SEMI, "';' after the assignment")
            return node
        if self.at(T.IF):
            return self.if_stmt()
        if self.at(T.WHILE):
            return self.while_stmt()
        if self.at(T.LBRACE):
            return self.block()
        if self.at(T.PRINT):
            node = self.print_stmt()
            self.expect(T.SEMI, "';' after print(...)")
            return node
        if self.at(T.ELSE):
            raise self.fail("'else' without a matching 'if'")
        if self.at(T.SEMI):
            raise self.fail("empty statement: unexpected ';'")
        raise self.fail(f"expected a statement, found {_show(tok)}")

    def decl(self) -> Decl:
        type_tok = self.advance()
        names = [self.name()]
        while self.at(T.COMMA):
            self.advance()
            names.append(self.name())
        self.expect(T.SEMI, "';' or ',' in the declaration")
        return Decl(type_tok.lexeme, names, line=type_tok.line, col=type_tok.col)

    def name(self) -> Id:
        tok = self.expect(T.ID, "a variable name")
        return Id(tok.lexeme, line=tok.line, col=tok.col)

    def assign(self) -> Assign:
        target = self.name()
        eq = self.look
        if not self.at(T.ASSIGN):
            hint = " (use '=' for assignment)" if self.at(T.RELOP) else ""
            raise self.fail(f"expected '=' after {target.name!r}, found {_show(eq)}{hint}")
        self.advance()
        expr = self.bool_expr()
        return Assign(target, expr, line=target.line, col=target.col)

    def condition(self, keyword: str) -> AstNode:
        open_ = self.expect(T.LPAREN, f"'(' after '{keyword}'")
        cond = self.bool_expr()
        if not self.at(T.RPAREN):
            raise self.fail(f"expected ')' to close '(' at line {open_.line}, column "
                            f"{open_.col}, found {_show(self.look)}")
        self.advance()
        return cond

    def if_stmt(self) -> If:
        kw = self.advance()
        cond = self.condition("if")
        then = self.stmt()
        else_, at = None, None
        if self.at(T.ELSE):                    # dangling else: the nearest if takes it
            at = self.advance()                # (see minilang/dangling.py)
            else_ = self.stmt()
        return If(cond, then, else_, line=kw.line, col=kw.col,
                  else_line=at.line if at else 0, else_col=at.col if at else 0)

    def while_stmt(self) -> While:
        kw = self.advance()
        cond = self.condition("while")
        return While(cond, self.stmt(), line=kw.line, col=kw.col)

    def block(self) -> Block:
        open_ = self.advance()
        stmts = self.stmt_list(top_level=False)
        if not self.at(T.RBRACE):
            raise self.fail(f"expected '}}' to close the block opened at line {open_.line}, "
                            f"column {open_.col}, found {_show(self.look)}")
        self.advance()
        return Block(stmts, line=open_.line, col=open_.col)

    def print_stmt(self) -> Print:
        kw = self.advance()
        return Print(self.condition("print"), line=kw.line, col=kw.col)

    # ------------------------------------------------------------------ expressions
    def _binary(self, sub, match) -> AstNode:
        """left-associative: sub ( op sub )*  while match(token) gives the operator."""
        left = sub()
        while (op := match(self.look)) is not None:
            tok = self.advance()
            right = sub()
            left = BinOp(op, left, right, line=tok.line, col=tok.col)
        return left

    def bool_expr(self) -> AstNode:
        return self._binary(self.join, lambda t: "||" if t.type is T.OR else None)

    def join(self) -> AstNode:
        return self._binary(self.equality, lambda t: "&&" if t.type is T.AND else None)

    def equality(self) -> AstNode:
        return self._binary(self.rel, lambda t: RELOP_TEXT[t.value]
                            if t.type is T.RELOP and t.value in EQUALITY else None)

    def rel(self) -> AstNode:
        left = self.expr()
        if self.at(T.RELOP) and self.look.value in RELATIONAL:   # not associative: at most one
            tok = self.advance()
            left = BinOp(RELOP_TEXT[tok.value], left, self.expr(), line=tok.line, col=tok.col)
            if self.at(T.RELOP) and self.look.value in RELATIONAL:
                raise self.fail(f"relational operators cannot be chained: "
                                f"{_show(self.look)} after a comparison")
        return left

    def expr(self) -> AstNode:
        return self._binary(self.term, lambda t: t.lexeme if t.type in (T.PLUS, T.MINUS) else None)

    def term(self) -> AstNode:
        return self._binary(self.unary, lambda t: t.lexeme if t.type in (T.STAR, T.SLASH) else None)

    def unary(self) -> AstNode:
        if self.at(T.NOT, T.MINUS):
            tok = self.advance()
            return UnOp(tok.lexeme, self.unary(), line=tok.line, col=tok.col)
        return self.factor()

    def factor(self) -> AstNode:
        tok = self.look
        if self.at(T.LPAREN):
            self.advance()
            inner = self.bool_expr()
            if not self.at(T.RPAREN):
                raise self.fail(f"expected ')' to close '(' at line {tok.line}, column "
                                f"{tok.col}, found {_show(self.look)}")
            self.advance()
            return inner
        if self.at(T.ID):
            self.advance()
            return Id(tok.lexeme, line=tok.line, col=tok.col)
        if self.at(T.NUM, T.REAL):
            self.advance()
            return Num(tok.value, line=tok.line, col=tok.col)
        raise self.fail(f"expected an operand (a name, a number or '('), found {_show(tok)}")


def parse(source: str) -> ParseResult:
    """Tokenize (Phase 1 lexer) and parse; lexical and syntax errors are both collected."""
    lexer = Lexer(source)
    tokens = lexer.tokenize()
    p = Parser(tokens)
    program = p.program()
    errors = sorted(list(lexer.errors.errors) + p.errors, key=lambda e: (e.line, e.col))
    return ParseResult(program, errors, tokens, p.recoveries)
