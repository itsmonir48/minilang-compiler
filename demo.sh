#!/usr/bin/env bash
# Every demo of the project, in order, with a heading for each part.
#
#   ./demo.sh            run everything
#   ./demo.sh --pause    wait for Enter before each part (for a live presentation)
#
# Commands that show an error on purpose are marked "(error expected)"; the script
# itself only fails if a command that should succeed fails.

set -u
cd "$(dirname "$0")"

if [ -x .venv/bin/python ]; then
    ML=(.venv/bin/python -m minilang)
else
    ML=(python3 -m minilang)
fi
PAUSE=0
[ "${1:-}" = "--pause" ] && PAUSE=1
FAILED=0

bold() { printf '\n\033[1;34m%s\033[0m\n' "$*"; }
part() {
    printf '\n\033[1;37;44m %s \033[0m\n' "$*"
    if [ "$PAUSE" = 1 ]; then read -r -p "(Enter to continue) " _; fi
}
run() {                     # run a command that should succeed
    bold "\$ minilang $*"
    "${ML[@]}" "$@" || { echo "!! FAILED: minilang $*"; FAILED=1; }
}
run_err() {                 # run a command that shows an error on purpose
    bold "\$ minilang $*   (error expected)"
    "${ML[@]}" "$@" 2>&1 || true
}

part "MiniLang compiler: source → tokens → syntax tree → semantic check → TAC → run"
run run examples/factorial.mini
run run examples/scopes.mini
run ast examples/factorial.mini
run semantic examples/scopes.mini
run tac examples/factorial.mini
run run examples/factorial.mini --trace 12
run dangling examples/dangling_else.mini
run_err ast examples/parser_errors.mini --recovery
run_err semantic examples/semantic_errors.mini

part "Chapter 3: lexical analysis"
run tokens examples/factorial.mini
run_err tokens examples/lexer_errors.mini
run tokens --buffer-size 8 --stats examples/scopes.mini
run strings banana
run regex
run regex no_abb abab abba bbaa
run regex --expand ab 1 3
if command -v flex >/dev/null && command -v gcc >/dev/null && command -v make >/dev/null; then
    bold "\$ make -C lex demo"
    make -s -C lex demo || { echo "!! FAILED: make -C lex demo"; FAILED=1; }
else
    bold "(flex, gcc or make not installed: the Flex programs in lex/ are skipped)"
fi

part "Chapter 2: syntax-directed translation"
run translate '9-5+2' --tree --trace
run translate '95-2+' --from postfix
run translate '+-952' --from prefix
run roman MCMXCIV --tree
run roman 2026
run check div3 --table 5
run check brackets '([]){()}'
run check left-list 'a, b, c'
run check right-list 'a, b, c'
run parsetree 'a + b * (c - 2)' --all

part "Chapter 4: grammars, top-down parsing"
run grammar expr --remove-left-recursion --left-factor
run grammar indirect_left_rec --remove-left-recursion
run grammar expr_ll1 --first-follow --ll1
run grammar dangling_else --ll1
run derive expr_ambiguous 'id+id*id'
run derive dangling_else_fixed 'if cond then if cond then other else other'
run derive ab_equal --language 4
run topdown backtrack cad --method backtrack
run_err topdown backtrack cd --method backtrack
run topdown expr_ll1 'id+id*id' --method predictive
run topdown expr_ll1 'id+id*id'
run_err topdown expr_ll1 'id+*id'

part "Chapter 4: bottom-up (LR) parsing"
run bottomup expr 'id*id+id' --table
run bottomup lr_l_eq_r --compare
run bottomup lr1_cc 'cdd' --method lalr --items
run bottomup expr_ambiguous_prec 'id+id*id+id' --method lalr
run bottomup dangling_else 'if cond then if cond then other else other' --method lalr
run compare 'id+id*id'

part "Chapter 4.9: Yacc (PLY) calculator"
run calc --spec
run calc -e 'x = 2 ^ 10; x / 3; 2 ^ 3 ^ 2; -2 ^ 2'
run_err calc -e $'x = 1\nx + * 2\nx + 1'
run calc -e '1 + 2 * 3' --trace

part "Done"
echo "Web interface: minilang ui   ·   tests: .venv/bin/pytest -q"
if [ "$FAILED" = 1 ]; then
    echo "!! some commands failed"
    exit 1
fi
echo "all demos ran"
