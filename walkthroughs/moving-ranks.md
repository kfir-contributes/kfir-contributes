# Bottleneck · Reusing a moving window

**[Tested fork patch](https://github.com/kfir-contributes/bottleneck/compare/e369acbfaeb3bf4c84864a8613f7b1271fb39b74...c078565f09c4dd040a7e632b034cf51ba2e86c49)** · [Issue #466](https://github.com/pydata/bottleneck/issues/466) · [Sparse windows](#seven-windows-and-seven-sorts) · [Native checks](https://github.com/kfir-contributes/bottleneck/actions/runs/49071961009/job/150947365835) · [34 project checks passed](https://github.com/kfir-contributes/bottleneck/actions/runs/49072370115)

A rolling rank answers a small question. Where does the newest value fall among the last *w* observations? The [original implementation](https://github.com/pydata/bottleneck/blob/e369acbfaeb3bf4c84864a8613f7b1271fb39b74/bottleneck/src/move_template.c#L641-L748) can make 4,095 comparisons to answer it, then repeat almost the same work one position later.

![A 4,096-value window on a Linux runner. In the four input families, the original takes 83 to 317 milliseconds and the patch takes 2.1 to 7.4 milliseconds.](rank-times.svg)

## A tie that exercises both counts

Take `[4, 1, 3, 4]`. The last value shares the top two places. Its zero-based rank is the mean of 2 and 3, or 2.5. Bottleneck scales that result to the range from −1 to 1, so the answer is **⅔**.

The patch asks two questions about the **earlier** values. How many are smaller than 4? Two. How many are at most 4? Three. Add those counts, divide by the number of earlier valid observations, then subtract one. The result is `(2 + 3) / 3 − 1`.

A missing newest observation gets `NaN`. Other missing values contribute neither to the counts nor the denominator. A lone observation gets zero if the minimum count allows it. The [interactive model](lab/README.md) lets you slide past ties and missing observations and compare each answer with a direct scan.

## Making those questions cheap

1. Sort the non-missing values of a block of at most two windows. Assign equal values the same index. Compare values in their original type so adjacent 64-bit integers stay distinct above 2⁵³.
2. Keep a Fenwick tree of frequencies at those indices. Remove the observation that just expired. Both questions are prefix sums. Insert the new observation **after** querying.
3. Start the next block with the previous *w* − 1 positions. Replay that overlap to rebuild the counts, then emit only new results. For width four, the second block starts at position six and its first output is at position nine.

Each full block covers at least *w* new output positions once the initial window is available. With an O(*w* log *w*) sort, the cost is O(*n* log *w*) over *n* observations. Scratch space is O(*w*) and is reused across rows. It holds sorted values with their original positions, each position’s index and the frequency tree. On a typical 64-bit build that is about 256 KiB for a width of 4,096, excluding the output and any workspace used internally by the sort.

## Where the extra work pays off

The chart and the next two tables report the [timing study](https://github.com/kfir-contributes/bottleneck/actions/runs/49038880886/job/150840239255) before the [precision correction](#can-later-values-change-an-earlier-rank). A [fresh comparison](https://github.com/kfir-contributes/bottleneck/actions/runs/49049726660/job/150875613396) with that correction took **342.587 ms for the original, 8.249 ms for the patch and 17.049 ms for pandas** at width 4,096. On entirely missing input, the original was faster at 0.022 ms versus 0.065 ms.

The table gives median milliseconds on **one** Ubuntu runner for 32,768 random float64 values. Each method ran once to warm up and six times in rotating order. All three used the same array and a minimum count of half the window. The pandas timer covers only `rolling.rank()`. The accuracy check separately normalizes its one-based average ranks.

| Window | Original | Patch | pandas |
| ---: | ---: | ---: | ---: |
| 32 | 3.162 | 3.105 | 6.746 |
| 128 | 8.483 | 8.753 | 8.517 |
| 256 | 14.409 | 15.307 | 9.246 |
| 512 | 28.216 | 6.432 | 10.208 |
| 1,024 | 66.471 | 6.895 | 11.356 |
| 4,096 | 317.029 | 7.388 | 13.685 |

The scan stays in use below 512 positions, for fewer than 129 potentially eligible outputs, or when scratch allocation fails. With the default minimum and a window spanning the entire input there is only one output to rank. That control took **0.054 ms** both ways, rounded to three decimals. At width 256 the unchanged scan ran slightly slower on this run. Hardware, compiler and timing noise matter.

The [saved data](lab/data/rank-times.json) also covers repeated int64 values, sorted float64 input and float32 input with every fifth value missing. A [second experiment](lab/data/rank-limits.csv) varies the number of possible outputs and the placement of gaps. The [chart generator](rank-plot.mjs) checks all 141 median times against the job log while it is available.

## When a block needs no sorting

One missing value can invalidate thousands of rankings. For a window of 4,096 and a minimum of 4,096, insert a gap at index zero and every 4,096 positions thereafter. Every full window contains a gap. Move those gaps just one position farther apart and seven windows in this array now qualify.

The first version of this check used the order of non-missing positions before sorting. For any proposed endpoint, look back to the nearest group of `min_count` observations ending there. They fit exactly when **last position − first position < window width**. If the closest group is too wide, using an older observation can only stretch it. Check each earlier endpoint until one qualifies or only the overlap remains. In the latter case, write missing results and skip the sort.

| Input, 32,768 values | Minimum | Ranks produced | Scan (ms) | Blocks (ms) | Blocks with check (ms) |
| --- | ---: | ---: | ---: | ---: | ---: |
| No gaps | 4,096 | 28,673 | 301.548 | 7.347 | 7.306 |
| Gap every 4,096 | 4,096 | 0 | 301.030 | 7.040 | 0.057 |
| Gap every 4,097 | 4,096 | 7 | 300.994 | 7.069 | 7.045 |
| Every other value missing | 2,048 | 14,337 | 90.477 | 3.432 | 3.425 |
| Every other value missing | 2,049 | 0 | 90.737 | 3.349 | 0.044 |
| All missing | 4,096 | 0 | 0.016 | 0.063 | 0.032 |

The columns compare the [original scan](https://github.com/pydata/bottleneck/tree/e369acbfaeb3bf4c84864a8613f7b1271fb39b74), the [first block implementation](https://github.com/kfir-contributes/bottleneck/commit/bfaab7e6f050cfb3e19461503b96b904300e24a4) and the [added check](https://github.com/kfir-contributes/bottleneck/commit/83525909d6e4233044c7f4242e32fe97593d07e4). Each column gives a median of six rotated samples. Fast calls ran in batches. The original still wins when **all** entries are missing because no observation starts a scan. In that version a single qualifying output could still require sorting an entire block.

**Try the counterexample.** In the [interactive example](lab/README.md), choose Bottleneck and **Missing data**. Positions 1, 4 and 8 contain values. A width of four and minimum of two allow positions 1 and 4 to share a window. Positions 4 and 8 are one place too far apart. Looking only at the final pair would throw away the answer at position 4. Remove position 1 and skipping becomes correct.

The [independent check](https://github.com/kfir-contributes/bottleneck/blob/4fc8633c48af84673a59048b11e152259940551c/.github/rank_limits.py) tried 536,034 combinations at widths one through seven. In 33,948 cases the last observation failed but an earlier one qualified. In another 6,134 only a position already processed in the overlap qualified. The [native regression](https://github.com/kfir-contributes/bottleneck/blob/83525909d6e4233044c7f4242e32fe97593d07e4/bottleneck/tests/move_test.py#L274-L283) checks the first case at width 512 in both floating types.

## Seven windows and seven sorts

Start with 32,768 random values. Require a complete window of 4,096. If every 4,097th observation is missing, starting at index zero, the first valid window runs from 1 through 4,096. The very next observation is missing. There are **seven** such runs. The earlier check skipped empty blocks, yet it sorted seven blocks for those seven answers.

The [revision](https://github.com/kfir-contributes/bottleneck/commit/c078565f09c4dd040a7e632b034cf51ba2e86c49) collects qualifying positions in the space reserved for the frequency tree. The code initializes the tree only if it sorts. For up to 32 positions, the code walks back to the earliest observation in each window and counts the lower and tied values directly. At the 33rd match it stops collecting and uses the block sort. Blocks without gaps keep their original path. The separate cutoff of 129 possible outputs decides whether to allocate any workspace at all.

| Gap interval | Valid ranks | Sort if any (ms) | Scan up to 128 (ms) | Scan up to 32 (ms) |
| --- | ---: | ---: | ---: | ---: |
| 4,096 | 0 | 0.071 | 0.081 | 0.083 |
| 4,097 | 7 | 8.993 | 0.109 | 0.112 |
| 4,128 | 224 | 9.000 | 0.850 | 0.854 |
| 4,129 | 231 | 9.044 | 0.876 | 9.017 |
| 8,192 | 16,384 | 9.172 | 5.353 | 5.351 |
| No gaps | 28,673 | 9.383 | 9.324 | 9.330 |

**Why stop at 32?** The [paired run](https://github.com/kfir-contributes/bottleneck/actions/runs/49071961009/job/150947365835) rotated three installed C extensions in one process. A separate sweep put a single run of valid endpoints across a block boundary. It tried random, repeated, ordered and equal values at five widths from 512 to 32,768. At 32 results, direct counts beat sorting in all 20 pairs. At 128, the [longer scan](https://github.com/kfir-contributes/bottleneck/commit/297158f93ef3b51ef01d5abe7f74ed92686048dc) won just four. For equal values at width 1,025, it took 0.115 ms against 0.040 ms for sorting.

There is a price. At interval 4,129 the longer scan wins by a factor of ten on this input. At 4,096 even the old empty-block check is a little faster. The cutoff limits the work on ordered data. The best choice depends on the input and machine. The [full table](lab/data/rank-sparse.csv) includes all 254 cases. Each time is the median of six samples.

**Try it.** Select **Gap spacing** in the [viewer](lab/README.md). At 8,192, four blocks sort and three scan. Blocks advance by 4,097 positions, so two blocks advance just two positions farther than the gap interval. The small counts go from one to three to five. The [browser model](lab/src/rank.ts) counts full periods and the remainder. It uses no input values. [Tests](lab/test/rank.test.mjs) check that calculation against 15,120 small examples.

**Check the switch.** Appending one value can take a block from 32 to 33 results. All 24 prefixes in the [native checks](https://github.com/kfir-contributes/bottleneck/blob/35a0fe57a84283963f2b581ac72e0988ad3f17a4/.github/rank_few.py) stayed identical. Another 192 inputs covered overlap boundaries, with 10,944 ranks checked by locating the ends of ties in independently sorted windows. The previous and revised builds also agreed at 6,147,108 positions on 336 arrays with gaps and different strides. A separate instrumented build verified which path ran and stayed out of the timings.

## Can later values change an earlier rank?

A ranking at time *t* can depend only on observations up to *t*. This gives a test even without a reference implementation. Run the same function on a short input, append more values, and compare the answers it already gave.

The [earlier patch](https://github.com/kfir-contributes/bottleneck/commit/83525909d6e4233044c7f4242e32fe97593d07e4) broke that rule. Four full windows use a scan. Appending 125 readings brings the total to 129, which selects the block algorithm. **Seven of the twelve shared results changed.** These are the first windows in three [recorded runs](https://github.com/kfir-contributes/bottleneck/actions/runs/49049726660/job/150875613396), each with the default minimum.

| First window, float32 | Earlier scan | Earlier blocks | Revised, both paths |
| --- | ---: | ---: | ---: |
| 8,388,609 zeroes and a final 1 | 1.000000238 | 1 | 1 |
| One missing value and 16,777,216 zeroes | 0 | NaN | NaN |
| 16,777,218 zeroes | NaN | −0.0000000596 | 0 |

Why did the last row go wrong twice? The scan counted observations in float32. At 16,777,216, adding one rounds back to the same value. A full window looked incomplete. The tree counted correctly, then rounded the average rank of 8,388,608.5 down to 8,388,608 **before** dividing. A perfect tie looked slightly negative.

The [correction](https://github.com/kfir-contributes/bottleneck/commit/00ff2ff104e75cfaeb5f3225b6c8a88d623af144) uses integer counters in the scan too. Once more than 2²³ earlier observations are present, float32 cannot represent every possible half-rank. For those windows, the code subtracts the number of higher values from the number of lower values **before** dividing by the number of earlier observations. An all-equal window now has an exact zero numerator. Smaller windows retain the original rounding.

The [native check](https://github.com/kfir-contributes/bottleneck/blob/0f219407bdad5e2863e42c039edaeeb9129997bc/.github/rank_limits.py#L168-L233) calculated the first and last places of each tie using integers and averaged them as a fraction. All 387 block outputs and 12 scan outputs agreed. The [interactive example](lab/README.md) uses the [36 saved values](lab/data/rank-precision.json) for the shared windows. Select **Float32** and switch from **All equal** to **One gap**. The expected result changes from zero to missing.

## What could break

- **Incorrect results after a block boundary.** The [crossing test](https://github.com/kfir-contributes/bottleneck/blob/4fc8633c48af84673a59048b11e152259940551c/.github/rank_windows.py) enumerates 4,096 ways for three observations to leave as three enter. It uses both infinities, zero and a missing value. Two floating types, three result positions and four minimum counts give 98,304 independent checks.
- **Changes hidden by approximate comparisons.** The [paired test](https://github.com/kfir-contributes/bottleneck/blob/4fc8633c48af84673a59048b11e152259940551c/.github/rank_profile.py) required matching data types and values with the original C extension across 720 arrays and 3,623,724 outputs, including reversed strides and windows on either side of the dispatch thresholds.
- **Counts too large for a float.** The result can change when the scan loses precision. In a separate float32 window of 8,388,609 elements, the newest value is the unique maximum. The old code adds a tie count of one to 16,777,216 in float32, which rounds away that unit. It returns 0.9999998808. The tree keeps integer counts, giving exactly 1. The test also checks the next 128 results against a closed-form answer.
- **Native memory or arithmetic errors.** The [instrumented job](https://github.com/kfir-contributes/bottleneck/actions/runs/49071961009/job/150947365571) passed the boundary checks and 22 rank tests with AddressSanitizer and UndefinedBehaviorSanitizer. Leak detection was off. The ordinary [Linux job](https://github.com/kfir-contributes/bottleneck/actions/runs/49071961009/job/150947365835) passed 227 tests with one expected failure in the project’s deliberate retention probe.

## Reproduce the comparison

Use Linux, Git, Python 3.12 and `uv`. The [measurement revision](https://github.com/kfir-contributes/bottleneck/blob/35a0fe57a84283963f2b581ac72e0988ad3f17a4/.github/workflows/ci.yml) contains the three files from the [feature branch](https://github.com/kfir-contributes/bottleneck/compare/e369acbfaeb3bf4c84864a8613f7b1271fb39b74...c078565f09c4dd040a7e632b034cf51ba2e86c49) plus the benchmark harness. The commands use a temporary directory. The largest case sorts more than 16 million records, so allow several GiB of free memory. The full workflow also runs the installed package tests and a separate instrumented build.

```sh
work=$(mktemp -d)
git clone https://github.com/kfir-contributes/bottleneck.git "$work/run"
cd "$work/run"
git switch --detach 35a0fe57a84283963f2b581ac72e0988ad3f17a4
git diff --exit-code c078565f09c4dd040a7e632b034cf51ba2e86c49 HEAD -- bottleneck asv_bench
mkdir "$work/upstream" "$work/blocks" "$work/sparse" "$work/precise" "$work/trial"
git archive 00ff2ff104e75cfaeb5f3225b6c8a88d623af144 | tar -x -C "$work/precise"
git archive 297158f93ef3b51ef01d5abe7f74ed92686048dc | tar -x -C "$work/trial"
git archive 83525909d6e4233044c7f4242e32fe97593d07e4 | tar -x -C "$work/sparse"
git archive bfaab7e6f050cfb3e19461503b96b904300e24a4 | tar -x -C "$work/blocks"
git archive e369acbfaeb3bf4c84864a8613f7b1271fb39b74 | tar -x -C "$work/upstream"
uv sync --python 3.12 --frozen --no-editable --group test
uv pip install pandas==3.1.2
uv pip install --target "$work/before" --no-deps "$work/upstream"
uv pip install --target "$work/prior" --no-deps "$work/blocks"
uv pip install --target "$work/previous" --no-deps "$work/sparse"
uv pip install --target "$work/earlier" --no-deps "$work/precise"
uv pip install --target "$work/longer" --no-deps "$work/trial"
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=1
.venv/bin/python -I -B .github/rank_few.py "$work/earlier" --trial "$work/longer"
.venv/bin/python -I -B .github/rank_limits.py "$work/before" "$work/prior" "$work/previous"
.venv/bin/python -I -B .github/rank_windows.py
.venv/bin/python -I -B .github/rank_profile.py "$work/before"
```

From the root of this portfolio, `node walkthroughs/rank-plot.mjs` checks the drawing against the saved data. To verify those data against the original job while GitHub retains the log, use an authenticated GitHub CLI and Node.js 24.

```sh
gh api repos/kfir-contributes/bottleneck/actions/jobs/150840239255/logs | node walkthroughs/rank-plot.mjs --verify-log
```

The [float32 replay](lab/test/precision.py) checks all 36 displayed measurements against the later job. It also accepts output from a fresh run of `rank_limits.py`.

```sh
gh api repos/kfir-contributes/bottleneck/actions/jobs/150875613396/logs | python -IB walkthroughs/lab/test/precision.py
```

The [spacing replay](lab/test/sparse.py) checks all 762 medians from the paired run against the saved table. For a new run, pipe the output of `rank_few.py` into the same script without `--exact`. It will check the cases, counts and viewer rows while allowing different timings.

```sh
gh api repos/kfir-contributes/bottleneck/actions/jobs/150947365835/logs | python -IB walkthroughs/lab/test/sparse.py --exact
```
