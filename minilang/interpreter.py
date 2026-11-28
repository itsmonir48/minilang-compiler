"""Runs three-address code (the last stage of the MiniLang compiler).

A program counter walks the list of quadruples; labels are found once in advance.
Values are Python ints and floats. MiniLang semantics:
  int / int     truncates toward zero (C), e.g. -7 / 2 = -3
  x / 0         runtime error, reported at the source position of the division
  comparisons   give 1 or 0
A step limit stops programs that never end (e.g. while (1) { }).
"""

from dataclasses import dataclass, field

from minilang.errors import CompileError
from minilang.tac import Quad

STEP_LIMIT = 200_000


@dataclass
class Step:
    pc: int
    instruction: str
    changed: dict[str, str]        # variable / temporary → new value (as text)
    output: str | None             # printed text, if any


@dataclass
class RunResult:
    output: list[str] = field(default_factory=list)
    error: CompileError | None = None
    steps: int = 0
    trace: list[Step] = field(default_factory=list)   # first `trace_limit` steps
    memory: dict[str, str] = field(default_factory=dict)

    @property
    def ok(self) -> bool:
        return self.error is None


def show(v: int | float) -> str:
    return str(v) if isinstance(v, int) else repr(v)


def run(code: list[Quad], step_limit: int = STEP_LIMIT, trace_limit: int = 0) -> RunResult:
    res = RunResult()
    labels = {q.result: i for i, q in enumerate(code) if q.op == "label"}
    mem: dict[str, int | float] = {}

    def value(x: str, q: Quad) -> int | float:
        if x[0].isdigit():
            return float(x) if "." in x or "e" in x.lower() else int(x)
        if x not in mem:
            raise _Runtime(f"{x!r} is used before it has a value", q)
        return mem[x]

    pc = 0
    last = Quad("label")                  # last instruction with a source position
    try:
        while pc < len(code):
            if res.steps >= step_limit:
                raise _Runtime(f"stopped after {step_limit} steps (an endless loop?)", last)
            q = code[pc]
            if q.line:
                last = q
            res.steps += 1
            changed: dict[str, str] = {}
            printed = None
            nxt = pc + 1
            op = q.op
            if op == "label":
                pass
            elif op == "goto":
                nxt = labels[q.result]
            elif op == "if":
                if value(q.arg1, q) != 0:
                    nxt = labels[q.result]
            elif op.startswith("if "):
                if compare(op[3:], value(q.arg1, q), value(q.arg2, q)):
                    nxt = labels[q.result]
            elif op == "print":
                printed = show(value(q.arg1, q))
                res.output.append(printed)
            else:
                if op == "=":
                    v = value(q.arg1, q)
                elif op == "minus":
                    v = -value(q.arg1, q)
                elif op == "int":
                    v = int(value(q.arg1, q))           # truncates toward zero
                elif op == "float":
                    v = float(value(q.arg1, q))
                else:
                    v = arith(op, value(q.arg1, q), value(q.arg2, q), q)
                mem[q.result] = v
                changed[q.result] = show(v)
            if len(res.trace) < trace_limit:
                res.trace.append(Step(pc, str(q), changed, printed))
            pc = nxt
    except _Runtime as e:
        res.error = CompileError("runtime", e.message, e.quad.line, e.quad.col)
    res.memory = {k: show(v) for k, v in mem.items()}
    return res


class _Runtime(Exception):
    def __init__(self, message: str, quad: Quad):
        super().__init__(message)
        self.message = message
        self.quad = quad


def compare(op: str, a, b) -> bool:
    return {"<": a < b, "<=": a <= b, ">": a > b, ">=": a >= b,
            "==": a == b, "!=": a != b}[op]


def arith(op: str, a, b, q: Quad):
    if op == "+":
        return a + b
    if op == "-":
        return a - b
    if op == "*":
        return a * b
    if op == "/":
        if b == 0:
            raise _Runtime("division by zero", q)
        if isinstance(a, int) and isinstance(b, int):
            quotient = abs(a) // abs(b)
            return quotient if (a >= 0) == (b >= 0) else -quotient
        return a / b
    if op in ("<", "<=", ">", ">=", "==", "!="):
        return int(compare(op, a, b))
    raise _Runtime(f"unknown operator {op!r}", q)
