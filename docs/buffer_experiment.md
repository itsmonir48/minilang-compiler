# Buffer-Size Experiment

### Input-buffer performance · Dragon Book, Section 3.2

> **Purpose**  
> Examine how changing the size of each buffer half affects reload frequency and
> lexer runtime, while checking that tokenization remains consistent.

**Generated:** 2026-11-26 · **Script:** `scripts/buffer_experiment.py`

---

## Experiment at a glance

| Measure | Value |
|---|---:|
| Input files | `factorial.mini` and `scopes.mini` |
| Repetitions of input | 400 |
| Input size | 317,200 characters |
| Tokens produced | 56,801 |
| Runs per buffer size | 5 |
| Longest lexeme | 5 characters (`while`) |
| Smallest working half size | **N = 5** |

## Results

The table reports the median of 5 runs for each buffer half size.
Token counts were identical at every size.

| Half size N | Half reloads | Median time (ms) | M chars/s |
|---|---|---|---|
| 8 | 39651 | 464.2 | 0.68 |
| 16 | 19826 | 341.6 | 0.93 |
| 64 | 4957 | 297.6 | 1.07 |
| 256 | 1240 | 295.7 | 1.07 |
| 1024 | 310 | 285.6 | 1.11 |
| 4096 | 78 | 281.8 | 1.13 |
| 16384 | 20 | 279.0 | 1.14 |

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
| Python | 3.14.10 |
| Operating system | Linux x86_64 |
| CPU | Intel(R) Core(TM) i5-8365U CPU @ 1.60GHz |

---

*Results are specific to this input and execution environment. Timing values are
measurements, not universal performance guarantees.*
