# When does a smaller parser lose?

**Python compiler experiment on a fork** · [Lark #190](https://github.com/lark-parser/lark/issues/190) · [Balanced grouping patch](https://github.com/kfir-contributes/lark/commit/e6c735c0e9cec4354b4cd7dfe40f11ef4e4c25df) · [Ten test configurations](https://github.com/kfir-contributes/lark/actions/runs/49088706784) · [Interactive example](../lab/README.md)

A command-line tool builds a parser and reads a short file. A service builds the same parser once and keeps it for hours. Which grammar should they use?

One experiment fed both versions the same twelve-letter record, `ABCDEFGHIJKL`. Each run timed construction and parsing together, took a reading after 1,000 records, then continued to 200,000. **The faster version switched in all six pairs of runs.**

| Total time, including construction | Original LALR | Balanced groups |
| --- | ---: | ---: |
| 1,000 records | 2.065 s | **0.082 s** |
| 200,000 records | **12.178 s** | 14.978 s |

[Raw readings](reuse.csv) · [Workload](reuse.py) · [Checks on the saved data](test_timings.py)

## Where the time went

The [twelve-field grammar](../optional-fields.md) accepts every ordered subset of twelve distinct letters. Each letter has a named rule. The original compiler enumerates all 4,096 subsets at construction time. The two experiments each build 46 rules by sharing smaller groups. Reading a full record then involves extra reductions to combine those groups.

Separate trials timed construction and repeated parsing. Each cell is a median of twelve samples on the same machine.

| LALR grammar | Rules | Build | First letter alone | Last letter alone | Full record |
| --- | ---: | ---: | ---: | ---: | ---: |
| Original | 4,108 | 2,292.85 ms | 10.24 µs | 10.07 µs | 55.37 µs |
| Suffix | 46 | 8.40 ms | 10.52 µs | 33.59 µs | 82.94 µs |
| Halves | 46 | 5.49 ms | 15.27 µs | 18.41 µs | 82.44 µs |

For this full record, the balanced compiler saved about 2.29 seconds up front and spent about 27 µs more per parse. Dividing those two differences suggests roughly 85,000 records before the setup saving runs out. The paired workloads test two points on opposite sides of that estimate. A workload that omits letters can cross at a different point.

**The parser algorithm matters too.** With Earley, the same full record took 51.29 ms on the original grammar and 1.29 ms with halves. In that case both construction and parsing got faster.

[All 264 measurements](windows.csv) · [Timing harness](timing.py)

## The same rule count hides different work

Now take 64 distinct optional terminals with brackets, so an absent value leaves a placeholder. There is no extra named rule per terminal in this example. Only the last field is present.

- **Suffix** peels off field 1, then 2, and so on. Reading the last field takes 63 reductions. Reading just the first takes one.
- **Halves** splits every group down the middle. Any single field takes six reductions.
- **Cap 8** asks for the fewest occupied LALR table entries among binary groupings that take at most eight reductions for any single field. This is a search over equivalent grammars. The compiler patch itself uses halves.

| Grouping | First field | Last field | Worst single field | Mask slots | Table entries |
| --- | ---: | ---: | ---: | ---: | ---: |
| Suffix | 1 | 63 | 63 | 2,269 | 4,286 |
| Halves | 6 | 6 | 6 | 574 | 6,110 |
| Cap 8 | 1 | 8 | 8 | 675 | 5,977 |

All three have **190 rules and 191 states**. Fewer mask slots can coexist with more populated cells in those states. Neither count measures the parser’s total memory.

In the [offline viewer](../lab/README.md), open **Lark → Tables**. Move the field slider to 1. Lower the step limit to 6, then raise it to 63. The search arrives at both extremes.

## Counting without generating every grammar

Each join has three nonempty alternatives. Take both children, just the left, or just the right. Only the root accepts an empty row. A path from a leaf to the root gives the reductions for that field alone.

Let `D` be the sum of all leaf depths and `R` the total number of right turns on all root-to-leaf paths. For `n ≥ 2` distinct optional terminals in this grammar family, the counts are

```text
mask slots    = D + 3n − 2
table entries = 4n − 2 + 3n(n − 1)/2 − R
```

**Masks.** At a join of groups of sizes `a` and `b`, omitting the left child needs `a` holes and one present symbol. Omitting the right needs `b` holes and one present symbol. Across the tree, every field contributes once per ancestor. Add two positions per join and `n` for the empty record. This explains the bound in the [regression test](https://github.com/kfir-contributes/lark/commit/e6c735c0e9cec4354b4cd7dfe40f11ef4e4c25df) since halving limits depth to `ceil(log₂ n)`.

**LALR cells.** The initial state has `2n` entries for the terminals, groups and end of input. Suppose a join has `s` terminals following it. All three possible reductions have `s + 1` lookaheads, including end of input. After the left child the parser also has `2b − 1` transitions into the right subtree. The accept state has no outgoing entries.

To sum `s`, count the groups entirely to the left of each leaf. At each right turn, its left sibling contributes `a − 1` such groups. Thus the total is the sum of `(a − 1)b` over joins. The sum of `ab` counts every pair of leaves once at its lowest common ancestor, and the sum of `b` is `R`. Substitution gives the second formula.

## Two ways to find a small table

The [Python search](shapes.py) maximizes right turns. For a split after `a` of the `n` fields, all `b = n − a` paths on the right gain one right turn. With `h` levels available, each side must fit into `h − 1` levels.

```text
best(1, h) = 0
best(n, h) = max over feasible splits of
             best(a, h − 1) + best(b, h − 1) + b
```

The [TypeScript version](../lab/src/table-plan.ts) counts state entries directly. Attaching the right subtree adds `b` lookaheads to each of the three reductions at every left join. The parent adds another `2b + 2` entries. Both searches break ties by minimizing mask slots, then choosing the shorter left side. Caching subproblems takes at most `O(hn²)` time and `O(hn)` entries.

## What the checks cover

- The [table check](verify.py) used the original Lark parser to build all 2,055 ordered binary groupings of two through nine fields from explicit grammar rules. The predictions matched the populated table cells and actual reductions for 862,116 valid inputs. All 84,647 repeated or reversed pairs were rejected.
- The [Python tests](test_shapes.py) independently counted the rows in 6,917 groupings through width ten. The [TypeScript tests](../lab/test/table-plan.test.mjs) matched the Python search on 1,758 plans and 77,673 field positions through width 64.
- With each compiler patch, live and reloaded LALR parsers together passed 18,832 valid cases and rejected 10,216 invalid ones. A mixed example with required delimiters used 20 productions with suffixes and 23 with halves. Both produced the same rows.

The formulas assume distinct optional terminals and this particular binary construction. The [eligibility checks](../optional-fields.md#what-broke-in-the-first-version) leave overlapping tokens, ignored input and edited terminals on the original path. [AnshulBhati01’s earlier proposal](https://github.com/lark-parser/lark/pull/1692) explored sharing optional fields more broadly.

## Reproduce the results

Use Python 3.12, Git and a POSIX shell in this directory. The optimizer and saved-data checks only need Python.

```sh
python -B shapes.py 64 --height 8
python -B -m unittest -v
python -IB timing.py report windows.csv
```

Extract the parser source from three pinned revisions of the fork. Use the same shell for the remaining commands.

```sh
set -eu
work=$(mktemp -d)
git clone --no-checkout --depth 5 --single-branch --branch experiment/balance-optional-fields \
  https://github.com/kfir-contributes/lark.git "$work/repo"
original=70bc2f773a047b2212e5af45771e9852b07e73f3
suffix=f1460df0f2c313a60fe3930372f1d45121e4b85b
halves=e6c735c0e9cec4354b4cd7dfe40f11ef4e4c25df
test "$(git -C "$work/repo" rev-parse HEAD)" = "$halves"
test "$(git -C "$work/repo" rev-parse HEAD^)" = "$suffix"
test "$(git -C "$work/repo" rev-parse HEAD~4)" = "$original"
for name in original suffix halves
do
  case "$name" in
    original) revision=$original ;;
    suffix) revision=$suffix ;;
    halves) revision=$halves ;;
  esac
  mkdir "$work/$name"
  git -C "$work/repo" archive "$revision" lark | tar -x -C "$work/$name"
  python -IB verify.py "$work/$name" "$name"
done
```

The timed trials take several minutes. Timings vary with the runtime, processor, power settings and other activity. The saved runs used CPython 3.12.10 on Windows with an AMD Ryzen 7 7445HS. The harness rotates the order of the versions, starts each sample in a fresh process and warms the grammar reader before starting the construction timer. Garbage collection stays enabled. Parsing times include the Python loop and position tracking. The 64-field benchmark excludes the original compiler to avoid expanding all subsets.

```sh
python -IB timing.py measure "$work/original" "$work/suffix" "$work/halves" \
  --rounds 12 > "$work/new.csv"
python -IB timing.py report "$work/new.csv"
export PYTHONHASHSEED=1234
for trial in 0 1 2 3 4 5
do
  order="original halves"
  if [ "$((trial % 2))" -eq 1 ]
  then
    order="halves original"
  fi
  for name in $order
  do
    python -sSB reuse.py "$work/$name"
  done
done
```

The last command prints the compiler name and cumulative nanoseconds at the two readings. The [saved pairs](reuse.csv) add the trial number and order within each pair.
