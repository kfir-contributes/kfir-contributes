# Bottleneck · Reusing a moving window

**[Tested fork patch](https://github.com/kfir-contributes/bottleneck/compare/e369acbfaeb3bf4c84864a8613f7b1271fb39b74...bfaab7e6f050cfb3e19461503b96b904300e24a4)** · [Issue #466](https://github.com/pydata/bottleneck/issues/466) · [Measurements and safety checks](https://github.com/kfir-contributes/bottleneck/actions/runs/49024964486) · [34 project checks passed](https://github.com/kfir-contributes/bottleneck/actions/runs/49025342247)

A rolling rank answers a small question. Where does the newest value fall among the last *w* observations? The [original implementation](https://github.com/pydata/bottleneck/blob/e369acbfaeb3bf4c84864a8613f7b1271fb39b74/bottleneck/src/move_template.c#L641-L748) can make 4,095 comparisons to answer it, then repeat almost the same work one position later.

![A 4,096-value window on a Linux runner. In the four input families, the original takes 107 to 423 milliseconds and the patch takes 2.8 to 9.8 milliseconds.](rank-times.svg)

## A tie that exercises both counts

Take `[4, 1, 3, 4]`. The last value shares the top two places. Its zero-based rank is the mean of 2 and 3, or 2.5. Bottleneck scales that result to the range from −1 to 1, so the answer is **⅔**.

The patch asks two questions about the **earlier** values. How many are smaller than 4? Two. How many are at most 4? Three. Add those counts, divide by the number of earlier valid observations, then subtract one. The result is `(2 + 3) / 3 − 1`.

A missing newest observation gets `NaN`. Other missing values contribute neither to the counts nor the denominator. A lone observation gets zero if the minimum count allows it. The [interactive model](lab/README.md) lets you slide past ties and missing observations and compare each answer with a direct scan.

## Making those questions cheap

1. Sort the non-missing values of a block of at most two windows. Assign equal values the same index. Compare values in their original type so adjacent 64-bit integers stay distinct above 2⁵³.
2. Keep a Fenwick tree of frequencies at those indices. Remove the observation that just expired. Both questions are prefix sums. Insert the new observation **after** querying.
3. Start the next block with the previous *w* − 1 positions. Replay that overlap to rebuild the counts, then emit only new results. For width four, the second block starts at position six and its first output is at position nine.

Each full block produces at least *w* results once the initial window is available. With an O(*w* log *w*) sort, the cost is O(*n* log *w*) over *n* observations. Scratch space is O(*w*) and is reused across rows. It holds sorted values with their original positions, each position’s index and the frequency tree. On a typical 64-bit build that is about 256 KiB for a width of 4,096, excluding the output and any workspace used internally by the sort.

## Where the extra work pays off

These are median milliseconds on **one** Ubuntu runner for 32,768 random float64 values. Each method ran once to warm up and six times in rotating order. All three used the same array and a minimum count of half the window. The pandas timer covers only `rolling.rank()`. The accuracy check separately normalizes its one-based average ranks.

| Window | Original | Patch | pandas |
| ---: | ---: | ---: | ---: |
| 32 | 4.161 | 4.076 | 9.068 |
| 128 | 14.546 | 14.414 | 11.860 |
| 256 | 19.458 | 20.159 | 13.025 |
| 512 | 36.995 | 8.511 | 14.357 |
| 1,024 | 89.568 | 9.149 | 16.047 |
| 4,096 | 422.546 | 9.760 | 19.392 |

The scan stays in use below 512 positions, for fewer than 129 potentially eligible outputs, or when scratch allocation fails. Its setup cost is tiny. With a full-width window and the default minimum there is only one output to rank. That control took **0.068 ms** before and **0.076 ms** after on the same job. The large speedups here apply to repeated work on wide windows. Timings change with hardware, data and compiler.

The [saved data](lab/data/rank-times.json) also covers repeated int64 values, sorted float64 input and float32 input with every fifth value missing. The [chart generator](rank-plot.mjs) checks all 72 medians against the job log when it is available.

## What could break

- **Incorrect results after a block boundary.** The [crossing test](https://github.com/kfir-contributes/bottleneck/blob/7bd7bc2603e53044b43e7ac136f6da167602aaf2/.github/rank_windows.py) enumerates 4,096 ways for three observations to leave as three enter. It uses both infinities, zero and a missing value. Two floating types, three result positions and four minimum counts give 98,304 independent checks.
- **Changes hidden by approximate comparisons.** The [paired test](https://github.com/kfir-contributes/bottleneck/blob/7bd7bc2603e53044b43e7ac136f6da167602aaf2/.github/rank_profile.py) required exact dtype and element equality with the original C extension across 720 arrays and 3,623,724 outputs, including reversed strides and windows on either side of the dispatch thresholds.
- **Native memory or arithmetic errors.** The [instrumented job](https://github.com/kfir-contributes/bottleneck/actions/runs/49024964486/job/150795231708) passed the boundary checks and 12 rank tests with AddressSanitizer and UndefinedBehaviorSanitizer. Leak detection was off. The ordinary [Linux job](https://github.com/kfir-contributes/bottleneck/actions/runs/49024964486/job/150795232040) passed 217 tests with one expected failure in the project’s deliberate retention probe.

## Reproduce the comparison

Use Linux, Git, Python 3.12 and `uv`. The [measurement revision](https://github.com/kfir-contributes/bottleneck/blob/7bd7bc2603e53044b43e7ac136f6da167602aaf2/.github/workflows/ci.yml) contains the three files from the [feature branch](https://github.com/kfir-contributes/bottleneck/commit/bfaab7e6f050cfb3e19461503b96b904300e24a4) plus the benchmark harness. The commands below use a new temporary directory. The full workflow also runs the installed package tests and a separate instrumented build.

```sh
work=$(mktemp -d)
git clone https://github.com/kfir-contributes/bottleneck.git "$work/run"
cd "$work/run"
git switch --detach 7bd7bc2603e53044b43e7ac136f6da167602aaf2
git diff --exit-code bfaab7e6f050cfb3e19461503b96b904300e24a4 HEAD -- bottleneck asv_bench
mkdir "$work/upstream"
git archive e369acbfaeb3bf4c84864a8613f7b1271fb39b74 | tar -x -C "$work/upstream"
uv sync --python 3.12 --frozen --no-editable --group test
uv pip install pandas==3.1.2
uv pip install --target "$work/before" --no-deps "$work/upstream"
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=1
.venv/bin/python -I -B .github/rank_windows.py
.venv/bin/python -I -B .github/rank_profile.py "$work/before"
```

From the root of this portfolio, `node walkthroughs/rank-plot.mjs` checks the drawing against the saved data. To verify those data against the original job while GitHub retains the log, use an authenticated GitHub CLI and Node.js 24.

```sh
gh api repos/kfir-contributes/bottleneck/actions/jobs/150795232040/logs | node walkthroughs/rank-plot.mjs --verify-log
```
