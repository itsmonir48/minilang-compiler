# MiniLang Compiler & Parser Workbench

[![tests](https://github.com/itsmonir48/minilang-compiler/actions/workflows/tests.yml/badge.svg)](https://github.com/itsmonir48/minilang-compiler/actions/workflows/tests.yml)

A small C-like language and a complete mini-compiler written in Python
(lexer → parser → AST → semantic check → three-address code → interpreter),
plus a grammar workbench for FIRST/FOLLOW, LL(1), SLR, CLR and LALR,
with step-by-step top-down and bottom-up parse traces.

CIT 412 Compiler Design and Automata Theory Sessional.

Status: complete (v1.0): every phase of the roadmap is done. See [ROADMAP.md](ROADMAP.md). Full explanation of the project: [docs/PROJECT_GUIDE.md](docs/PROJECT_GUIDE.md) ·
lab sheet coverage: [docs/lab_mapping.md](docs/lab_mapping.md) · lab report: [docs/report.md](docs/report.md).

## Setup

```bash
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/pip install -e .
# web interface (needs Node.js 18+; `minilang ui` also does this on its first run)
npm --prefix frontend ci && npm --prefix frontend run build
.venv/bin/pytest -q
.venv/bin/minilang --version
```

## Try it

```bash
minilang ui                                      # web interface (React); the first run builds it with npm
minilang ui --classic                            # the older Streamlit interface
minilang tokens examples/factorial.mini          # Lexeme | Token | Attribute table
minilang tokens examples/lexer_errors.mini       # 4 lexical errors with line:col
minilang ast examples/factorial.mini             # syntax tree of a whole program
minilang ast examples/parser_errors.mini --recovery   # 3 syntax errors in one run (panic mode)
minilang run examples/factorial.mini             # compile and run: prints 120
minilang semantic examples/semantic_errors.mini  # symbol tables, 3 errors and 1 warning
minilang tac examples/factorial.mini             # three-address code (--quads for a table)
minilang run examples/scopes.mini --trace 20     # the first 20 executed instructions
minilang dangling examples/dangling_else.mini    # which if gets each else, then the output
minilang tokens --buffer-size 8 --stats examples/scopes.mini
minilang strings abcd                            # prefixes, suffixes, substrings, ...
minilang regex                                   # list the regular definitions
minilang regex no_abb abab abba
minilang translate '9-5+2' --tree --trace          # infix -> postfix/prefix, annotated tree, 2.5 trace
minilang translate '95-2+' --from postfix          # postfix -> infix/prefix
minilang roman MCMXCIV --tree                      # Roman <-> integer (direction is detected)
minilang check div3 --table 6                      # num -> 11 | 1001 | num 0 | num num
minilang check brackets '([]){}'                   # balanced brackets
minilang grammar expr --remove-left-recursion --ll1 # grammar workbench (grammars/*.txt)
minilang grammar expr_ll1 --first-follow --ll1      # FIRST / FOLLOW, LL(1) table
minilang derive expr_ambiguous 'id+id*id'           # 2 parse trees: ambiguous
minilang derive ab_equal --language 4               # strings of L(G) up to length 4
minilang topdown backtrack cad --method backtrack   # try, fail, backtrack
minilang topdown expr_ll1 'id+id*id'                # Stack | Input | Action
minilang parsetree 'a + b * (c - 2)' --all         # parse tree, derivations, AST
minilang bottomup expr 'id*id+id' --table          # SLR table and the shift-reduce trace (Fig. 4.38)
minilang bottomup lr_l_eq_r --compare              # SLR conflict, LALR and LR(1) fine
minilang bottomup lr1_cc 'cdd' --method lalr --items   # LALR states merged from LR(1)
minilang compare 'id+id*id'                        # LL(1) and SLR traces side by side
minilang calc                                      # Yacc (PLY) desk calculator, interactive
minilang calc -e 'x = 2 ^ 10; x / 3' --trace       # every shift / reduce / recovery step
minilang calc --spec                               # the grammar as a Yacc .y file
minilang repl                                      # interactive MiniLang
./demo.sh                                          # every demo in order (--pause for a presentation)
minilang parsetree '9-5+2' --dot tree.dot           # Graphviz file (add --png if dot is installed)
make -C lex demo                                 # Flex programs (needs flex + gcc)
python scripts/buffer_experiment.py              # writes docs/buffer_experiment.md
```

## Layout

| Path | Contents |
|---|---|
| `minilang/` | the compiler and workbench package (engine) |
| `frontend/` | web interface: React + TypeScript + Tailwind (Vite), served by `minilang ui` |
| `minilang/webapi.py` | JSON API (FastAPI) that the web interface calls; no algorithm lives here |
| `yacc_calc/` | desk calculator built with PLY (Python Lex-Yacc), Chapter 4.9 |
| `app/` | the older Streamlit interface (`minilang ui --classic`) |
| `examples/` | sample `.mini` programs; `*.expected` holds the expected output of valid programs |
| `tests/` | pytest tests; `tests/expected/` holds golden outputs (`pytest --update-golden` rewrites them) |
| `grammars/` | grammar files for the workbench |
| `lex/` | Flex programs (`make -C lex demo`) |
| `scripts/` | experiment scripts; results go to `docs/` |
| `docs/` | lab mapping and report |
