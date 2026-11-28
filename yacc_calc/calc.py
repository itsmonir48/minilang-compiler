"""A desk calculator with PLY (Python Lex-Yacc), as in the Yacc examples of 4.9.

PLY is a Python implementation of Lex and Yacc: tokens are regular expressions
(like a Lex specification), grammar rules are written in the docstrings of p_ functions
(like the rules section of a Yacc file), and PLY builds an LALR(1) table from them. It
is used here because Bison is not installed on the development machine; the grammar,
the precedence declarations and the error token work as in Yacc.

Input: one statement per line (or several, separated by ';'):
    expr                print the value
    name = expr         assign
Expressions: numbers, names, + - * / %, ^ (power, right-associative), unary minus,
( ), and the functions sqrt, abs, int.

Error recovery (4.9.4): the rule  line : error NEWLINE  makes a syntax error skip to the
end of its line, report it, and go on with the next line, like
    lines : error '\\n' { yyerror("reenter previous line:"); yyerrok; }
in the textbook. Errors while evaluating (an unknown name, division by zero) are
reported for their line too.
"""

import io
import math
import re
import threading
from dataclasses import dataclass, field

import ply.lex as lex
import ply.yacc as yacc

# ----------------------------------------------------------------------------- lexer

tokens = ("NUMBER", "NAME", "NEWLINE", "PLUS", "MINUS", "TIMES", "DIVIDE", "MOD", "POWER",
          "LPAREN", "RPAREN", "ASSIGN")

t_PLUS = r"\+"
t_MINUS = r"-"
t_TIMES = r"\*"
t_DIVIDE = r"/"
t_MOD = r"%"
t_POWER = r"\^"
t_LPAREN = r"\("
t_RPAREN = r"\)"
t_ASSIGN = r"="
t_ignore = " \t\r"
t_ignore_COMMENT = r"\#.*"


def t_NUMBER(t):
    r"\d+\.\d*([eE][+-]?\d+)?|\.\d+([eE][+-]?\d+)?|\d+([eE][+-]?\d+)?"
    t.value = float(t.value) if any(c in t.value for c in ".eE") else int(t.value)
    return t


def t_NAME(t):
    r"[A-Za-z_][A-Za-z0-9_]*"
    return t


def t_NEWLINE(t):
    r"\n|;"
    if t.value == "\n":
        t.lexer.lineno += 1
    return t


def t_error(t):
    t.lexer.calc.report(t.lineno, _column(t), f"illegal character {t.value[0]!r}", "lexer")
    t.lexer.skip(1)


# ----------------------------------------------------------------------------- parser

# like  %right '='  %left '+' '-'  %left '*' '/' '%'  %right UMINUS  %right '^'
precedence = (
    ("left", "PLUS", "MINUS"),
    ("left", "TIMES", "DIVIDE", "MOD"),
    ("right", "UMINUS"),
    ("right", "POWER"),
)

FUNCTIONS = {"sqrt": math.sqrt, "abs": abs, "int": int}


def p_lines(p):
    """lines : lines line
             | line"""


def p_line_expr(p):
    "line : expr NEWLINE"
    p.parser.calc.result(p.lineno(2), p[1])


def p_line_assign(p):
    "line : NAME ASSIGN expr NEWLINE"
    calc = p.parser.calc
    if p[3] is not None:
        calc.variables[p[1]] = p[3]
        calc.result(p.lineno(4), p[3], assigned=p[1])


def p_line_empty(p):
    "line : NEWLINE"


def p_line_error(p):
    "line : error NEWLINE"
    p.parser.calc.recovered(p.lineno(2))
    p.parser.errok()                       # yyerrok: leave error recovery at once


def p_expr_binop(p):
    """expr : expr PLUS expr
            | expr MINUS expr
            | expr TIMES expr
            | expr DIVIDE expr
            | expr MOD expr
            | expr POWER expr"""
    a, op, b = p[1], p[2], p[3]
    if a is None or b is None:
        p[0] = None
        return
    calc = p.parser.calc
    if op in "/%" and b == 0:
        calc.report(p.lineno(2), _column_of(p, 2), "division by zero", "runtime")
        p[0] = None
    elif op == "+":
        p[0] = a + b
    elif op == "-":
        p[0] = a - b
    elif op == "*":
        p[0] = a * b
    elif op == "/":
        p[0] = a / b if isinstance(a, float) or isinstance(b, float) or a % b else a // b
    elif op == "%":
        p[0] = a % b
    else:
        try:
            p[0] = a ** b
        except OverflowError:
            calc.report(p.lineno(2), _column_of(p, 2), "number too large", "runtime")
            p[0] = None


def p_expr_uminus(p):
    "expr : MINUS expr %prec UMINUS"
    p[0] = None if p[2] is None else -p[2]


def p_expr_group(p):
    "expr : LPAREN expr RPAREN"
    p[0] = p[2]


def p_expr_number(p):
    "expr : NUMBER"
    p[0] = p[1]


def p_expr_name(p):
    "expr : NAME"
    calc = p.parser.calc
    if p[1] not in calc.variables:
        calc.report(p.lineno(1), _column_of(p, 1), f"{p[1]!r} has no value", "runtime")
        p[0] = None
    else:
        p[0] = calc.variables[p[1]]


def p_expr_call(p):
    "expr : NAME LPAREN expr RPAREN"
    calc = p.parser.calc
    fn = FUNCTIONS.get(p[1])
    if fn is None:
        calc.report(p.lineno(1), _column_of(p, 1),
                    f"unknown function {p[1]!r} (known: {', '.join(FUNCTIONS)})", "runtime")
        p[0] = None
    elif p[3] is None:
        p[0] = None
    else:
        try:
            p[0] = fn(p[3])
        except ValueError as e:
            calc.report(p.lineno(1), _column_of(p, 1), f"{p[1]}: {e}", "runtime")
            p[0] = None


def p_error(t):
    if t is None:                          # cannot happen: the input always ends in '\n'
        return
    calc = t.lexer.calc
    found = "end of line" if t.type == "NEWLINE" else repr(str(t.value))
    calc.report(t.lineno, _column(t), f"unexpected {found}", "syntax")


# ----------------------------------------------------------------------------- helpers

def _column(t) -> int:
    data = t.lexer.lexdata
    start = data.rfind("\n", 0, t.lexpos) + 1
    return t.lexpos - start + 1


def _column_of(p, i: int) -> int:
    pos = p.lexpos(i)
    data = p.lexer.lexdata
    return pos - (data.rfind("\n", 0, pos) + 1) + 1


@dataclass
class Message:
    line: int
    col: int
    message: str
    kind: str                      # lexer | syntax | runtime


@dataclass
class LineResult:
    line: int
    text: str
    values: list[str] = field(default_factory=list)     # one per statement: "18", "x = 18"
    messages: list[Message] = field(default_factory=list)
    recovered: bool = False        # the error rule skipped (part of) this line

    @property
    def shown(self) -> str:
        return "; ".join(self.values)


def _show(v: int | float) -> str:
    return str(v) if isinstance(v, int) else f"{v:.10g}"


@dataclass
class TraceStep:
    state: int
    stack: str           # grammar symbols on the stack, then the lookahead token
    action: str          # "shift, go to 9" / "reduce by expr → NUMBER, go to 3" / ...


_TOKEN = re.compile(r"LexToken\((\w+),([^,]*),\d+,\d+\)")


def _parse_trace(log: str) -> list[TraceStep]:
    """PLY's debug log as a list of moves. PLY's error lines become the panic-mode steps:
    the syntax error, popping states until one can shift `error`, discarding input."""
    steps: list[TraceStep] = []
    state, stack = 0, ""
    in_error = False
    for line in log.splitlines():
        if line.startswith("State  :"):
            state = int(line.split(":", 1)[1])
        elif line.startswith("Stack  :"):
            stack = _TOKEN.sub(r"\1(\2)", line.split(":", 1)[1].strip()).replace("$end", "$")
        elif line.startswith("Action :"):
            in_error = in_error and stack.endswith(". error")   # shifting `error` is recovery
            act = line.split(":", 1)[1].strip()
            act = re.sub(r"Reduce rule \[(.*?) -> (.*?)\] with \[.*\] and goto state (\d+)",
                         lambda m: f"reduce by {m.group(1)} → {m.group(2) or 'ε'}, go to {m.group(3)}",
                         act)
            act = re.sub(r"Shift and goto state (\d+)", r"shift, go to \1", act)
            steps.append(TraceStep(state, stack, act))
        elif line.startswith("ERROR: Error  :"):
            where = _TOKEN.sub(r"\1(\2)", line.split(":", 2)[2].strip()).replace("$end", "$")
            if not in_error:
                kind = "syntax error: no action for this token; start recovery"
                in_error = True
            elif where.endswith(". error"):
                kind = "pop a state: it cannot shift error"
            else:
                kind = f"discard input {where.split('. ', 1)[1]}"
            steps.append(TraceStep(state, where, kind))
        elif line.startswith("Done   :"):
            steps.append(TraceStep(state, stack, "accept"))
    return steps


# PLY builds the lexer and the LALR table once; parsing reuses them (with a lock, because
# the web server may serve several requests at the same time)
_BUILD_LOCK = threading.Lock()
_lexer = None
_parser = None
_report = ""


def _build():
    global _lexer, _parser, _report
    with _BUILD_LOCK:
        if _parser is None:
            import sys
            log = io.StringIO()
            _lexer = lex.lex(module=sys.modules[__name__], optimize=False)
            _parser = yacc.yacc(module=sys.modules[__name__], write_tables=False,
                                debug=True, debuglog=yacc.PlyLogger(log),
                                errorlog=yacc.NullLogger())
            _report = log.getvalue()
    return _lexer, _parser


def grammar_text() -> str:
    """The grammar as Yacc would show it: numbered productions."""
    _, parser = _build()
    out = []
    for i, prod in enumerate(parser.productions):
        if i == 0:
            continue
        out.append(f"{i:>3}  {prod.name} → {' '.join(prod.prod) or 'ε'}")
    return "\n".join(out)


def yacc_spec() -> str:
    """The parser written out as a Yacc (.y) specification: declarations and rules."""
    _, parser = _build()
    out = ["%token " + " ".join(t for t in tokens if t != "NEWLINE") + " NEWLINE"]
    out += [f"%{assoc} {' '.join(names)}" for assoc, *names in precedence]
    out.append("%%")
    rules: dict[str, list[str]] = {}
    for prod in parser.productions[1:]:
        body = " ".join(prod.prod) or "/* empty */"
        if prod.name == "expr" and tuple(prod.prod) == ("MINUS", "expr"):
            body += " %prec UMINUS"
        rules.setdefault(prod.name, []).append(body)
    for name, bodies in rules.items():
        out.append(f"{name} : " + f"\n{' ' * len(name)} | ".join(bodies) + f"\n{' ' * len(name)} ;")
    return "\n".join(out)


def lalr_report() -> str:
    """PLY's description of the grammar and the LALR states (like Yacc's y.output)."""
    _build()
    return _report


class Calculator:
    """One calculator session: variables live as long as the object."""

    def __init__(self) -> None:
        self.variables: dict[str, int | float] = {}
        self._lines: dict[int, LineResult] = {}

    # called from the grammar actions
    def _line(self, n: int) -> LineResult:
        return self._lines.setdefault(n, LineResult(n, ""))

    def result(self, n: int, value, assigned: str | None = None) -> None:
        if value is not None:
            text = _show(value)
            self._line(n).values.append(f"{assigned} = {text}" if assigned else text)

    def report(self, n: int, col: int, message: str, kind: str) -> None:
        self._line(n).messages.append(Message(n, col, message, kind))

    def recovered(self, n: int) -> None:
        self._line(n).recovered = True

    def run(self, text: str, trace: bool = False) -> tuple[list[LineResult], list[TraceStep]]:
        """Evaluate every line. Returns the results per line and, with trace=True, every
        shift and reduce of PLY's LALR parser."""
        lexer, parser = _build()
        with _BUILD_LOCK:                   # PLY's lexer and parser keep state
            self._lines = {}
            source = text if text.endswith("\n") else text + "\n"
            lexer.lineno = 1
            lexer.calc = self
            parser.calc = self
            log = io.StringIO()
            parser.parse(source, lexer=lexer,
                         debug=yacc.PlyLogger(log) if trace else False, tracking=True)
            lexer.calc = parser.calc = None
        out = []
        for n, line_text in enumerate(text.split("\n"), start=1):
            r = self._lines.get(n, LineResult(n, ""))
            r.text = line_text
            if line_text.strip() or r.messages:
                out.append(r)
        return out, _parse_trace(log.getvalue()) if trace else []
