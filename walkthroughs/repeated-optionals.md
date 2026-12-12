# Lark · Which duplicate parses are real?

**Tested Python patch on a fork** · [Issue #1436](https://github.com/lark-parser/lark/issues/1436) · [Compiler and regression tests](https://github.com/kfir-contributes/lark/compare/70bc2f773a047b2212e5af45771e9852b07e73f3...14b126b71099959fdf9abbb1853bb470d97d5979) · [Python matrix](https://github.com/kfir-contributes/lark/actions/runs/49036500488) · [Independent comparison](https://github.com/kfir-contributes/lark/actions/runs/49036680715)

Give two grammars the text `abcdefgh`. One has a separate optional group for each letter. The other lets either of two rules read each letter. Lark returned 256 identical-looking trees for each grammar.

A tempting fix is to keep just one copy of each tree. That loses 255 meaningful choices in the second grammar.

![Eight letters in two grammars. The patch reduces paths with redundant empty iterations from 256 to 1. It keeps all 256 choices between two distinct rules.](parse-trees.svg)

In the [offline viewer](lab/README.md), open **Lark** and select **Two rules**. Toggle a letter. The highlighted path changes and the visible tree stays the same. Select **Both** to add an empty alternative to those two rules.

## A three-letter reproduction

The underscore in `_left` and `_right` tells Lark to inline those rules in the resulting tree. Their names disappear, so two distinct paths can produce exactly the same tree.

```python
from lark import Lark
from lark.visitors import CollapseAmbiguities

rules = """
_left: A | B | C
_right: A | B | C
A: "a"
B: "b"
C: "c"
"""
for body in ("(A?)* (B?)* (C?)*", "(_left | _right)*", "(_left | _right | )*"):
    parser = Lark(f"start: {body}\n{rules}", parser="earley", ambiguity="explicit")
    trees = CollapseAmbiguities().transform(parser.parse("abc"))
    print(body, len(trees), len(set(trees)))
```

| Grammar | Original results | Distinct tree shapes | Patched results |
| --- | ---: | ---: | ---: |
| Optional groups | 8 | 1 | 1 |
| Two named choices per letter | 8 | 1 | 8 |
| Two named choices and an empty alternative | 16 | 1 | 8 |

Each count measures the results Lark actually returns after expanding the explicit alternatives. At the grammar level, a repeated empty match could be inserted arbitrarily many times. The convention used here counts ways to consume the input and ignores extra iterations that do nothing.

## Fix the expansion before parsing

For a repeated block `X`, Lark generates a helper rule `H`. A plus uses `H` directly. A star normally adds an empty choice outside it.

```text
H → X | H X
```

When `X` is `A?`, substitution gives four alternatives.

```text
H → A | empty | H A | H
```

The last alternative calls the same rule at the same input position. There are also two ways to get the first `A`, directly or after an empty match. The [revised compiler](https://github.com/kfir-contributes/lark/blob/14b126b71099959fdf9abbb1853bb470d97d5979/lark/load_grammar.py#L259-L280) removes the explicit empty choice from the part it repeats. For `(A?)*` and `(A?)+` the resulting rules are equivalent to the following.

```text
group → positive | empty
positive → A | positive A
```

Every nonempty sequence has a final letter. The letters before it are either absent or form another positive sequence. There is exactly one way to generate the empty sequence. The plus can also match an empty string because one occurrence of `A?` can itself be empty.

The compiler simplifies a copy and keeps the original expression as the cache key. The outer choice gets its own generated rule. That way, two [different aliases](https://github.com/kfir-contributes/lark/blob/14b126b71099959fdf9abbb1853bb470d97d5979/tests/test_parser.py#L561-L573) still give two different results on empty input.

## The counterexample that changed the fix

The [first attempt](https://github.com/kfir-contributes/lark/commit/528cb38769dc6283b5275d038e03b283250ac12a) passed the count comparison. It used a single rule `H → empty | H A`. A second parser exposed a problem with that design.

```python
from lark import Lark

grammar = """
    start: (A?)* B | A C
    A: "a"
    B: "b"
    C: "c"
"""
for algorithm in ("earley", "lalr"):
    parser = Lark(grammar, parser=algorithm)
    for text in ("b", "ab", "aab", "ac"):
        assert parser.parse(text).children == list(text)
```

The LALR parser needs to see what follows the first `a` to distinguish `ab` from `ac`. With the single helper, shifting that first letter committed it to the `A C` branch. It rejected `ab` and `aab`. The [new test](https://github.com/kfir-contributes/lark/blob/14b126b71099959fdf9abbb1853bb470d97d5979/tests/test_parser.py#L70-L82) checks all four strings. The revised compiler applies the change only to Earley and preserves the existing LALR rules.

Another test uses `start: (item?)*` with an [empty named rule](https://github.com/kfir-contributes/lark/blob/14b126b71099959fdf9abbb1853bb470d97d5979/tests/test_parser.py#L549-L555) called `item`. Skipping it produces no children. Matching it produces a visible `item` node, even on empty input. The revised grammar keeps both outcomes.

The [same 16 focused tests](https://github.com/kfir-contributes/lark/actions/runs/49036680715) run against three versions. The counts below include individual failed subtests.

| Version | What the tests caught |
| --- | --- |
| [Original](https://github.com/lark-parser/lark/commit/70bc2f773a047b2212e5af45771e9852b07e73f3) | 24 failed assertions, including duplicate optional parses |
| [First attempt](https://github.com/kfir-contributes/lark/commit/528cb38769dc6283b5275d038e03b283250ac12a) | Three failures for the missing named node and two LALR errors |
| [Revision](https://github.com/kfir-contributes/lark/commit/14b126b71099959fdf9abbb1853bb470d97d5979) | All 16 tests passed |

This change handles explicit empty alternatives in Earley repetition syntax. Bracket placeholders such as `[A]` keep their existing treatment. A general analysis of rules that can match empty input through other named rules is outside the patch.

## Check the counts independently

The [Python checker](https://github.com/kfir-contributes/lark/blob/a08f923c1369815f80da590e5dd80d3195ffecd8/.github/check_repetitions.py) specifies the nonempty pieces for each example separately. For `A? B?`, the pieces are `a`, `b` and `ab`. The string `ab` therefore has two valid decompositions, a single piece or two pieces.

For a nonempty prefix, count each possible last piece and add the counts for the shorter prefixes it leaves. Two named rules that spell the same piece each contribute to that sum. The empty prefix starts with one decomposition. Empty input itself is checked separately for the difference between plus and star.

| Check | Result |
| --- | --- |
| 18 block expressions × 2 operators × 3 Earley lexers × 127 strings of length 0–6 | Agreement rose from 10,287 to **13,716 of 13,716** |
| Inputs with multiple expected parses | All 1,764 matched after the patch |
| Control comparisons without an empty alternative | All 3,810 matched on both revisions |
| Tree shape, token positions and rejection against an equivalent star | 4,800 comparisons passed. LALR cases use a closing token to avoid a pre-existing end-of-input grammar conflict. |
| Alternatives sharing a prefix and endings that require a final `A B` | All 3,630 prefix and 1,815 suffix comparisons passed |
| LALR compatibility with the original | Both versions compiled the same 400 of 480 configurations. Generated rules and all 48,400 input outcomes matched. |
| Reconstructing the input from its tree | All 16 round trips passed with and without an extra token processing step |
| Project checks on the fork | [10 Python configurations](https://github.com/kfir-contributes/lark/actions/runs/49036500488) and [type and formatting checks](https://github.com/kfir-contributes/lark/actions/runs/49036500507) passed |

The 127 strings cover every string of up to six characters over `a` and `b`. The LALR compatibility check compares each compiled grammar on every string of up to four characters over `a`, `b` and `c`. The diagram uses a separate experiment with up to eight distinct letters. These are bounded checks.

## Reproduce the measurements

From the root of this portfolio, with Git and Python 3.12 available, run the following commands. The comparison script checks the source revisions and checker digest, loads each library in its own Python process and compares all 48 saved counts. It also compares the two digests of the LALR rules, positions and results. It leaves the checkout unchanged.

```sh
git clone --single-branch --branch ci/check-repetition-parses https://github.com/kfir-contributes/lark.git lark-review
python -I -B walkthroughs/replay-parses.py lark-review
```

[Replay script](replay-parses.py) · [Saved counts](lab/data/parse-counts.json) · [Figure source](parse-plot.mjs) · [Interactive model](lab/src/derivations.ts) · [Route tests](lab/test/derivations.test.mjs)
