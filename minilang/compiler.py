"""The whole MiniLang compiler: source → tokens → syntax tree → semantic check →
three-address code → run.

The stages run in order; three-address code is generated only for a program without
lexical, syntax or semantic errors (warnings are allowed).
"""

from dataclasses import dataclass, field

from minilang.errors import CompileError
from minilang.interpreter import RunResult, run
from minilang.parser import ParseResult, parse
from minilang.semantic import SemanticResult, check
from minilang.tac import Quad, generate


@dataclass
class Compilation:
    source: str
    parsed: ParseResult
    semantic: SemanticResult | None = None
    code: list[Quad] = field(default_factory=list)

    @property
    def errors(self) -> list[CompileError]:
        sem = self.semantic.errors if self.semantic else []
        return sorted(self.parsed.errors + sem, key=lambda e: (e.line, e.col))

    @property
    def warnings(self) -> list[CompileError]:
        return self.semantic.warnings if self.semantic else []

    @property
    def ok(self) -> bool:
        return not self.errors

    def run(self, **kw) -> RunResult:
        if not self.ok:
            raise ValueError("the program has errors; it cannot run")
        return run(self.code, **kw)


def compile_source(source: str) -> Compilation:
    c = Compilation(source, parse(source))
    if c.parsed.errors:                 # the tree is incomplete: names may be missing
        return c
    c.semantic = check(c.parsed.program)
    if c.semantic.ok:
        c.code = generate(c.parsed.program, c.semantic)
    return c
