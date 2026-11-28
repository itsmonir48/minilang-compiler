"""Interactive MiniLang: type statements one by one and see their effect at once.

Every accepted line is added to a program; the whole program is compiled (all phases)
and run again, and only the new output is shown. A line with an error is reported and
not kept. A bare expression such as  n * 2  is shown as if it were  print(n * 2);
"""

from minilang.ast_nodes import render
from minilang.compiler import compile_source
from minilang.lexer import Lexer
from minilang.tac import listing
from minilang.tokens import TokenType as T

HELP = """MiniLang interactive mode. Type statements; a bare expression is printed.
  :tokens CODE   tokens of CODE          :ast    syntax tree of the program
  :tac           three-address code      :vars   variables and their values
  :program       the program so far      :reset  start again
  :help          this text               :quit   leave (or Ctrl+D)"""

STATEMENT_START = ("int ", "float ", "if", "while", "print", "{")


class Repl:
    def __init__(self) -> None:
        self.lines: list[str] = []
        self.pending: list[str] = []          # lines of a block that is still open
        self.outputs = 0

    @property
    def program(self) -> str:
        return "\n".join(self.lines) + ("\n" if self.lines else "")

    @property
    def prompt(self) -> str:
        return "...  " if self.pending else "mini> "

    def feed(self, line: str) -> str:
        """Process one input line; returns the text to show (may be empty)."""
        stripped = line.strip()
        if not self.pending and stripped.startswith(":"):
            return self.command(stripped)
        if not stripped and not self.pending:
            return ""
        self.pending.append(line)
        text = "\n".join(self.pending)
        if text.count("{") > text.count("}"):
            return ""                         # wait for the rest of the block
        self.pending = []
        return self.add(text)

    def add(self, text: str) -> str:
        code = text.strip()
        is_expr = not code.endswith((";", "}")) and not code.startswith(STATEMENT_START)
        if is_expr:
            code = f"print({code});"
        candidate = self.program + code + "\n"
        c = compile_source(candidate)
        first = len(self.lines) + 1
        new_errors = [e for e in c.errors if e.line >= first] or c.errors
        if new_errors:
            out = []
            for e in new_errors:
                col = e.col - len("print(") if is_expr else e.col   # column in what was typed
                where = f"col {col}: " if e.line >= first else ""
                out.append(f"{e.kind} error: {where}{e.message}")
            return "\n".join(out) + ("" if is_expr else "\n    (not kept)")
        result = c.run()
        warnings = [w for w in c.warnings if w.line >= first]
        if is_expr:                           # show the value; the program does not change
            if result.error:
                return f"runtime error: {result.error.message}"
            return "\n".join(result.output[self.outputs:])
        self.lines.extend(code.split("\n"))
        new = result.output[self.outputs:]
        self.outputs = len(result.output)
        out = [f"warning: {w.message}" for w in warnings] + new
        if result.error:
            out.append(f"runtime error: {result.error.message}")
            self.lines = self.lines[: first - 1]          # do not keep a failing line
            self.outputs = len(compile_source(self.program).run().output) if self.lines else 0
        return "\n".join(out)

    def command(self, cmd: str) -> str:
        name, _, arg = cmd.partition(" ")
        if name in (":help", ":h", ":?"):
            return HELP
        if name == ":reset":
            self.__init__()
            return "(program cleared)"
        if name == ":program":
            return self.program.rstrip() or "(empty)"
        if name == ":tokens":
            toks = Lexer(arg).tokenize()
            return "  ".join(f"<{t.type.value}, {t.lexeme}>" for t in toks if t.type is not T.EOF)
        c = compile_source(self.program)
        if name == ":ast":
            return render(c.parsed.program) if self.lines else "(empty)"
        if name == ":tac":
            return listing(c.code) if c.code else "(empty)"
        if name == ":vars":
            if not c.ok or not self.lines:
                return "(no variables)"
            mem = c.run().memory
            syms = c.semantic.tables.all_symbols()
            rows = [f"{s.name:<10} {s.type:<6} {mem.get(s.unique, '?')}"
                    + (f"   ({s.unique})" if s.unique != s.name else "") for s in syms]
            return "\n".join(rows) or "(no variables)"
        if name in (":quit", ":q", ":exit"):
            raise EOFError
        return f"unknown command {name}; type :help"


def main() -> int:
    r = Repl()
    print(HELP)
    while True:
        try:
            line = input(r.prompt)
        except (EOFError, KeyboardInterrupt):
            print()
            return 0
        try:
            out = r.feed(line)
        except EOFError:
            return 0
        if out:
            print(out)
