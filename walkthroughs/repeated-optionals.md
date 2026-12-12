# Lark · Which duplicate parses are real?

**Tested Python patch on a fork** · [Issue #1436](https://github.com/lark-parser/lark/issues/1436) · [Two-file change](https://github.com/kfir-contributes/lark/compare/70bc2f773a047b2212e5af45771e9852b07e73f3...528cb38769dc6283b5275d038e03b283250ac12a) · [Python matrix](https://github.com/kfir-contributes/lark/actions/runs/49032400998) · [Independent comparison](https://github.com/kfir-contributes/lark/actions/runs/49032935727)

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

The last alternative calls the same rule at the same input position. There are also two ways to get the first `A`, directly or after an empty match. For an operand with an explicit empty alternative, the [compiler change](https://github.com/kfir-contributes/lark/blob/528cb38769dc6283b5275d038e03b283250ac12a/lark/load_grammar.py#L246-L273) gives the helper one stopping point.

```text
H → empty | H A
```

The helper already accepts zero occurrences. Both the star and the plus can use it directly in this case. Every nonempty sequence still has a last block. Removing that block leaves a shorter sequence accepted by the same rule. Conversely, each recursive step appends one of the original nonempty alternatives. No input needs an extra empty iteration.

Two details came from testing intermediate fixes.

- **Keep the original expression as the cache key.** Simplifying the expression in place could make separately named alternatives share a helper. The patch simplifies a copy.
- **Keep the empty choice inside that helper.** Moving it to the enclosing rule could erase one alias on empty input. The [regression tests](https://github.com/kfir-contributes/lark/blob/528cb38769dc6283b5275d038e03b283250ac12a/tests/test_parser.py#L520-L551) check both the empty string and a single letter.

The change targets directly expressed empty alternatives in repetition syntax. User-defined empty rules and bracketed placeholders such as `[A]` have their own semantics. Detecting empty matches through arbitrary chains of named rules is outside this patch.

## Check the counts independently

The [Python checker](https://github.com/kfir-contributes/lark/blob/f8fea094cc14c818213cdc54e532c654adc27b85/.github/check_repetitions.py) specifies the nonempty pieces for each example separately. For `A? B?`, the pieces are `a`, `b` and `ab`. The string `ab` therefore has two valid decompositions, a single piece or two pieces.

For a nonempty prefix, count each possible last piece and add the counts for the shorter prefixes it leaves. Two named rules that spell the same piece each contribute to that sum. The empty prefix starts with one decomposition. Empty input itself is checked separately for the difference between plus and star.

| Check | Result |
| --- | --- |
| 18 block expressions × 2 operators × 3 Earley lexers × 127 strings of length 0–6 | Agreement rose from 10,287 to **13,716 of 13,716** |
| Inputs with multiple expected parses | All 1,764 matched after the patch |
| Control comparisons without an empty alternative | All 3,810 matched on both revisions |
| Tree shape, token positions and rejection against an equivalent star | All 4,800 comparisons passed across five Earley and LALR configurations |
| Project checks on the fork | [10 Python configurations](https://github.com/kfir-contributes/lark/actions/runs/49032400998) and [type and formatting checks](https://github.com/kfir-contributes/lark/actions/runs/49032401012) passed |

The 127 strings cover every string of up to six characters over `a` and `b`. The diagram uses a separate experiment with up to eight distinct letters. These are bounded checks.

## Reproduce the measurements

From the root of this portfolio, with Git and Python 3.12 available, run the following commands. The comparison script checks the source revisions and checker digest, loads each library in its own Python process and compares all 48 saved counts. It leaves the checkout unchanged.

```sh
git clone --single-branch --branch ci/check-repetition-parses https://github.com/kfir-contributes/lark.git lark-review
python -I -B walkthroughs/replay-parses.py lark-review
```

[Replay script](replay-parses.py) · [Saved counts](lab/data/parse-counts.json) · [Figure source](parse-plot.mjs) · [Interactive model](lab/src/derivations.ts) · [Route tests](lab/test/derivations.test.mjs)
