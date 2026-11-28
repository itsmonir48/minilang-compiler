"""Chained symbol tables, one per block (2.7, Fig. 2.37).

    Env(parent)      a new table for a block; it points to the enclosing block's table
    put(name, sym)   declare in this block only
    get(name)        look in this block, then in the enclosing ones (innermost wins)

Each symbol also gets a unique name (x, x.1, x.2 ...) so that later phases can tell a
shadowing inner x from the outer x without knowing about scopes.
"""

from dataclasses import dataclass, field


@dataclass
class Symbol:
    name: str            # as written in the program
    type: str            # "int" | "float"
    line: int
    col: int
    unique: str          # name used in three-address code
    scope: int           # id of the Env that declares it


@dataclass
class Env:
    parent: "Env | None" = None
    id: int = 0
    depth: int = 0
    line: int = 0                       # where the block starts (0 = the whole program)
    table: dict[str, Symbol] = field(default_factory=dict)

    def put(self, sym: Symbol) -> None:
        self.table[sym.name] = sym

    def get_here(self, name: str) -> Symbol | None:
        return self.table.get(name)

    def get(self, name: str) -> Symbol | None:
        env: Env | None = self
        while env is not None:
            if name in env.table:
                return env.table[name]
            env = env.parent
        return None


class SymbolTables:
    """All the scopes of one program, created while the semantic check walks the tree."""

    def __init__(self) -> None:
        self.scopes: list[Env] = []
        self._uses: dict[str, int] = {}          # how many symbols share a source name
        self.current = self.open(line=0)

    def open(self, line: int) -> Env:
        parent = getattr(self, "current", None)
        env = Env(parent, id=len(self.scopes), depth=0 if parent is None else parent.depth + 1,
                  line=line)
        self.scopes.append(env)
        self.current = env
        return env

    def close(self) -> None:
        assert self.current.parent is not None, "cannot close the global scope"
        self.current = self.current.parent

    def declare(self, name: str, type_: str, line: int, col: int) -> Symbol:
        n = self._uses.get(name, 0)
        self._uses[name] = n + 1
        sym = Symbol(name, type_, line, col, name if n == 0 else f"{name}.{n}",
                     self.current.id)
        self.current.put(sym)
        return sym

    def all_symbols(self) -> list[Symbol]:
        return [s for env in self.scopes for s in env.table.values()]
