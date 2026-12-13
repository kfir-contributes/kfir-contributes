# Lark · Which duplicate parses are real?

**Tested Python patch on a fork** · [Issue #1436](https://github.com/lark-parser/lark/issues/1436) · [Compiler and regression tests](https://github.com/kfir-contributes/lark/compare/70bc2f773a047b2212e5af45771e9852b07e73f3...f52c0fc43a1ff39622210acc8ecab521a435d507) · [Python matrix](https://github.com/kfir-contributes/lark/actions/runs/49042749312) · [Independent comparison](https://github.com/kfir-contributes/lark/actions/runs/49042873034)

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

The last alternative calls the same rule at the same input position. There are also two ways to get the first `A`, directly or after an empty match. The [revised compiler](https://github.com/kfir-contributes/lark/blob/f52c0fc43a1ff39622210acc8ecab521a435d507/lark/load_grammar.py#L271-L293) removes the explicit empty choice from the part it repeats. For `(A?)*` and `(A?)+` the resulting rules are equivalent to the following.

```text
group → positive | empty
positive → A | positive A
```

Every nonempty sequence has a final letter. The letters before it are either absent or form another positive sequence. There is exactly one way to generate the empty sequence. The plus can also match an empty string because one occurrence of `A?` can itself be empty.

The compiler simplifies a copy and uses the original expression and its token visibility when looking up a generated rule. The outer choice gets its own generated rule. That way, two [different aliases](https://github.com/kfir-contributes/lark/blob/f52c0fc43a1ff39622210acc8ecab521a435d507/tests/test_parser.py#L576-L588) still give two different results on empty input.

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

The LALR parser needs to see what follows the first `a` to distinguish `ab` from `ac`. With the single helper, shifting that first letter committed it to the `A C` branch. It rejected `ab` and `aab`. The [new test](https://github.com/kfir-contributes/lark/blob/f52c0fc43a1ff39622210acc8ecab521a435d507/tests/test_parser.py#L70-L82) checks all four strings. The revised compiler applies the change only to Earley and preserves the existing LALR rules.

Another test uses `start: (item?)*` with an [empty named rule](https://github.com/kfir-contributes/lark/blob/f52c0fc43a1ff39622210acc8ecab521a435d507/tests/test_parser.py#L564-L570) called `item`. Skipping it produces no children. Matching it produces a visible `item` node, even on empty input. The revised grammar keeps both outcomes.

The [regression run](https://github.com/kfir-contributes/lark/actions/runs/49042873034) checks four versions. The first 16 tests cover parse counts, the shared prefix and the visible empty node. Three more run the token tests below on different lexers. Failures include individual subtests.

| Version | What the tests caught |
| --- | --- |
| [Original](https://github.com/lark-parser/lark/commit/70bc2f773a047b2212e5af45771e9852b07e73f3) | 24 failed assertions, including duplicate optional parses |
| [First attempt](https://github.com/kfir-contributes/lark/commit/528cb38769dc6283b5275d038e03b283250ac12a) | Three failures for the missing named node and two LALR errors |
| [Earley revision](https://github.com/kfir-contributes/lark/commit/14b126b71099959fdf9abbb1853bb470d97d5979) | Passed the original 16 tests but failed all 18 new token cases |
| [Revised cache key](https://github.com/kfir-contributes/lark/commit/f52c0fc43a1ff39622210acc8ecab521a435d507) | All 19 tests passed |

## When two rules read the same letters

There is a second way a fix can look convincing. A parser can return the right number of trees and still put the wrong letters in them.

In Lark, a named terminal such as `A` usually stays in the tree. A quoted literal such as `"a"` consumes the same character and usually disappears. Both rules below read `ab`. The left rule should keep `a`, the right rule `b`.

```python
from lark import Lark

header = 'start: left "-" right\nA: "a"\nB: "b"\n'
rules = ['left: ((A "b")?)*', 'right: ("a" B)+']
for order in (rules, rules[::-1]):
    parser = Lark(header + "\n".join(order), parser="earley", ambiguity="resolve")
    tree = parser.parse("ab-ab")
    kept = ["".join(child.children) for child in tree.children]
    assert kept == ["a", "b"], kept
```

| Declaration order | Original | Earlier patch | Current patch |
| --- | --- | --- | --- |
| Left first | a · b | a · a | a · b |
| Right first | a · b | b · b | a · b |

Removing the empty step exposed a shared repetition. Lark compares terminals by name and kind. That is enough to recognize the same language, but the cached rule also determines which children survive. The first declaration supplied both rules’ output choices. The [new key](https://github.com/kfir-contributes/lark/blob/f52c0fc43a1ff39622210acc8ecab521a435d507/lark/load_grammar.py#L247-L258) includes the ordered filter flags for Earley. The [regression test](https://github.com/kfir-contributes/lark/blob/f52c0fc43a1ff39622210acc8ecab521a435d507/tests/test_parser.py#L543-L556) also covers rules marked with `!`, which keep their literals.

In the [viewer](lab/README.md), open **Lark → Tokens**. Change the rule order, then make both rules keep the same letter. The earlier bug disappears until the rules differ again. The [saved trees](lab/data/token-trees.json) cover all 16 pairs of choices in both orders. Each result comes from [running the parser](parse-tokens.py) with all three Earley lexers.

| Correct token output | Original | Earlier patch | Current patch |
| --- | ---: | ---: | ---: |
| One terminal, nine forms on each side | 2,376 / 2,916 | 1,440 / 2,916 | 2,916 / 2,916 |
| Two terminals, all 16 combinations of retained letters | 432 / 576 | 144 / 576 | 576 / 576 |

The one-terminal set varies the declaration order, lexer, input length and how a rule keeps a literal. The two-terminal set varies the repetition form and checks the actual letters. Counting children alone would miss the swap in the example.

This change handles explicit empty alternatives in Earley repetition syntax. Bracket placeholders such as `[A]` keep their existing treatment. A general analysis of rules that can match empty input through other named rules is outside the patch.

## Check the counts independently

The [Python checker](https://github.com/kfir-contributes/lark/blob/1fd8f0e520b981f999256e9a64ddcd3168c80b88/.github/check_repetitions.py) specifies the nonempty pieces for each example separately. For `A? B?`, the pieces are `a`, `b` and `ab`. The string `ab` therefore has two valid decompositions, a single piece or two pieces.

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
| Project checks on the fork | [10 Python configurations](https://github.com/kfir-contributes/lark/actions/runs/49042749312) and [type and formatting checks](https://github.com/kfir-contributes/lark/actions/runs/49042749300) passed |

The 127 strings cover every string of up to six characters over `a` and `b`. The LALR compatibility check compares each compiled grammar on every string of up to four characters over `a`, `b` and `c`. The diagram uses a separate experiment with up to eight distinct letters. These are bounded checks.

## Counting parses without listing them

Give the grammar `(_left | _right | )*` a string of 1,024 copies of `a`. Both named rules consume one `a`. Each letter gives two choices, so skipping empty iterations leaves exactly **2<sup>1024</sup> derivations**. Writing that number takes 309 decimal digits.

Lark can return a shared parse forest. This graph stores common subtrees once. The [counter](https://github.com/kfir-contributes/lark/blob/56e08121eae468071be4a81de2e865bf69efbf9b/.github/check_forests.py) walks it from the leaves up.

- A token or an empty production contributes one way to match.
- Add counts at a symbol because its alternatives are separate choices.
- Multiply counts within a production because each child needs a match.

For example, two letters give `(1 + 1) × (1 + 1) = 4`. The counter computes each node’s result once and uses exact integers. A cycle prevents a bottom-up evaluation. The test reports it separately.

On the original revision, 411 grammar, input and lexer combinations produced cyclic forests. On the patch, [all 411 counts matched](https://github.com/kfir-contributes/lark/actions/runs/49045175268). Each lexer represented the 1,024-letter example in **13,312 nodes**. Another 111 controls passed on both versions. In 189 small cases the counter agreed with an explicit enumeration of the patched parser’s trees.

The checks include two independent counting problems. If a step takes one or two letters, the final step leaves either one or two fewer letters. Adding those counts gives the Fibonacci recurrence. If three groups divide a run of `n` letters and each group may be empty, choosing two separators among `n + 2` positions gives `(n + 2)(n + 1)/2` splits.

A limit is visible in `((A?)*)*`. The outer repetition refers to another generated rule that can itself match nothing. That graph can still contain a cycle. The patch only removes empty branches exposed directly when the compiler simplifies a repeated expression.

## Reproduce the measurements

From the root of this portfolio, with Git and Python 3.12 available, run the following commands. The comparison script checks the source revisions and checker digest, loads each library in its own Python process and compares the 48 saved counts and 96 token trees. It also compares the two digests of the LALR rules, positions and results. It leaves the checkout unchanged.

```sh
git clone --single-branch --branch ci/check-repetition-parses https://github.com/kfir-contributes/lark.git lark-review
python -I -B walkthroughs/replay-parses.py lark-review
```

To check the forest, run the commands below in Bash from the same directory. Both snapshots come from that same clone. The commands extract only the library and the comparison script into a temporary directory.

```sh
work=$(mktemp -d)
mkdir "$work/before" "$work/after"
git -C lark-review archive 70bc2f773a047b2212e5af45771e9852b07e73f3 lark | tar -x -C "$work/before"
git -C lark-review archive 56e08121eae468071be4a81de2e865bf69efbf9b lark .github/check_forests.py | tar -x -C "$work/after"
python -IB "$work/after/.github/check_forests.py" "$work/before" --baseline
python -IB "$work/after/.github/check_forests.py" "$work/after"
```

[Replay script](replay-parses.py) · [Saved counts](lab/data/parse-counts.json) · [Figure source](parse-plot.mjs) · [Interactive model](lab/src/derivations.ts) · [Route tests](lab/test/derivations.test.mjs)
