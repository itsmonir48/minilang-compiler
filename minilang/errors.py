"""One error type for every compiler phase, printed with the source line and a caret."""

from dataclasses import dataclass, field


@dataclass
class CompileError(Exception):
    """An error found while compiling.

    kind:    which phase found it: "lexer", "parser", "semantic", "runtime", ...
    message: human-readable description
    line:    1-based line number (0 if unknown)
    col:     1-based column number (0 if unknown)
    """

    kind: str
    message: str
    line: int = 0
    col: int = 0

    def __post_init__(self) -> None:
        super().__init__(self.message)

    def __reduce__(self):
        # Exception pickling only keeps args=(message,); keep every field
        return (CompileError, (self.kind, self.message, self.line, self.col))

    def format(self, source: str | None = None) -> str:
        """Return the message; if the source text is given, add the line and a caret."""
        tag = "warning" if self.kind == "warning" else f"error[{self.kind}]"
        if self.line <= 0:
            return f"{tag}: {self.message}"
        header = f"{tag} line {self.line}, col {self.col}: {self.message}"
        if source is None:
            return header
        lines = source.splitlines()
        if self.line > len(lines):
            return header
        raw = lines[self.line - 1]
        text = raw.expandtabs(4)
        caret = " " * len(raw[: max(self.col - 1, 0)].expandtabs(4)) + "^"
        return f"{header}\n    {text}\n    {caret}"


@dataclass
class ErrorList:
    """Collects errors so one run can report many of them (panic-mode style)."""

    errors: list[CompileError] = field(default_factory=list)

    def add(self, error: CompileError) -> None:
        self.errors.append(error)

    def __bool__(self) -> bool:
        return bool(self.errors)

    def __len__(self) -> int:
        return len(self.errors)

    def format(self, source: str | None = None) -> str:
        return "\n".join(e.format(source) for e in self.errors)
