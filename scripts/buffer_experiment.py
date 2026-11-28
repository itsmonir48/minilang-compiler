"""Buffer-size experiment (Dragon Book 3.2: trade-offs of the buffer size).

Lexes one large generated input with different buffer half sizes N and records
the number of half reloads and the lexing time. Writes the result to
docs/buffer_experiment.md. Every number in that file comes from this script.

Run:  .venv/bin/python scripts/buffer_experiment.py
"""

import platform
import statistics
import sys
import time
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from minilang.lexer import Lexer  # noqa: E402
from minilang.report import render_table  # noqa: E402

SIZES = [8, 16, 64, 256, 1024, 4096, 16384]
REPEATS = 5
COPIES = 400


def make_input() -> str:
    parts = [(ROOT / "examples" / f"{n}.mini").read_text() for n in ("factorial", "scopes")]
    return "\n".join(parts) * COPIES


def cpu_name() -> str:
    try:
        for line in Path("/proc/cpuinfo").read_text().splitlines():
            if line.startswith("model name"):
                return line.split(":", 1)[1].strip()
    except OSError:
        pass
    return platform.processor() or "unknown"


def longest_lexeme(text: str) -> tuple[int, str]:
    tokens = Lexer(text).tokenize()
    tok = max(tokens, key=lambda t: len(t.lexeme))
    return len(tok.lexeme), tok.lexeme


def smallest_working_size(text: str) -> int:
    n = 1
    while True:
        lexer = Lexer(text, half_size=n)
        lexer.tokenize()
        if not lexer.errors:
            return n
        n += 1


def run(text: str, n: int) -> tuple[int, int, float]:
    times = []
    for _ in range(REPEATS):
        lexer = Lexer(text, half_size=n)
        start = time.perf_counter()
        tokens = lexer.tokenize()
        times.append(time.perf_counter() - start)
        assert not lexer.errors, lexer.errors.format()
    return len(tokens), lexer.buf.reloads, statistics.median(times)


def main() -> None:
    text = make_input()
    rows = []
    reference = None
    for n in SIZES:
        count, reloads, seconds = run(text, n)
        if reference is None:
            reference = count
        assert count == reference, "token count changed with the buffer size"
        rows.append([n, reloads, f"{seconds * 1000:.1f}", f"{len(text) / seconds / 1e6:.2f}"])

    longest, longest_text = longest_lexeme(text)
    smallest = smallest_working_size(text)
    table = render_table(
        ["Half size N", "Half reloads", "Median time (ms)", "M chars/s"], rows, markdown=True)
    out = f"""# Buffer-Size Experiment

### Input-buffer performance · Dragon Book, Section 3.2

> **Purpose**  
> Examine how changing the size of each buffer half affects reload frequency and
> lexer runtime, while checking that tokenization remains consistent.

**Generated:** {date.today().isoformat()} · **Script:** `scripts/buffer_experiment.py`

---

## Experiment at a glance

| Measure | Value |
|---|---:|
| Input files | `factorial.mini` and `scopes.mini` |
| Repetitions of input | {COPIES:,} |
| Input size | {len(text):,} characters |
| Tokens produced | {reference:,} |
| Runs per buffer size | {REPEATS} |
| Longest lexeme | {longest} characters (`{longest_text}`) |
| Smallest working half size | **N = {smallest}** |

## Results

The table reports the median of {REPEATS} runs for each buffer half size.
Token counts were identical at every size.

{table}

## Key observations

- **Reload frequency:** larger buffer halves require fewer reloads. Each reload
  supplies another chunk of up to N characters.
- **Runtime:** the measured time varies less than the reload count in this Python
  implementation; per-character processing contributes substantially to runtime.
- **Minimum size:** the smallest successful N is specific to this input. The
  longest lexeme must fit in one half; the lookahead character may be in the
  other half.
- **Practical context:** in a C scanner, reading a chunk can involve I/O overhead.
  That is a general explanation, not a measurement made by this experiment.

## Method

The script combines `examples/factorial.mini` and `examples/scopes.mini`, repeats
the input, then lexes it with each configured half size. It records reloads and
elapsed time, using the median across repeated runs. It also checks that all
buffer sizes produce the same number of tokens and searches for the smallest
half size that lexes this input without error.

## Environment

| Component | Details |
|---|---|
| Python | {platform.python_version()} |
| Operating system | {platform.system()} {platform.machine()} |
| CPU | {cpu_name()} |

---

*Results are specific to this input and execution environment. Timing values are
measurements, not universal performance guarantees.*
"""
    (ROOT / "docs").mkdir(exist_ok=True)
    (ROOT / "docs" / "buffer_experiment.md").write_text(out, encoding="utf-8")
    print(out)


if __name__ == "__main__":
    main()
