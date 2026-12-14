# Lark · Which duplicate parses are real?

**[Open Python PR · #1736](https://github.com/lark-parser/lark/pull/1736)** · [Issue #1436](https://github.com/lark-parser/lark/issues/1436) · [Compiler and regression tests](https://github.com/kfir-contributes/lark/compare/70bc2f773a047b2212e5af45771e9852b07e73f3...0d1919c4689c1753b2262382cf87316b4a309c90) · [Python matrix](https://github.com/kfir-contributes/lark/actions/runs/49093751163) · [Earlier four-way comparison](https://github.com/kfir-contributes/lark/actions/runs/49060215648)

Give two grammars the text `abcdefgh`. One has a separate optional group for each letter. The other lets either of two rules read each letter. Lark returned 256 identical-looking trees for each grammar.

A tempting fix is to keep just one copy of each tree. That loses 255 meaningful choices in the second grammar.

![Eight letters in two grammars. The patch reduces paths with redundant empty iterations from 256 to 1. It keeps all 256 choices between two distinct rules.](parse-trees.svg)

[Default answer](#when-the-default-answer-changed) · [Separate the two fixes](#separating-two-fixes) · [Nested repetitions](#why-order-changes-the-count) · [Large ranges](#why-the-limit-of-50-mattered) · [Run the checks](#reproduce-the-measurements)

The [offline viewer](lab/README.md) uses an [earlier experiment](https://github.com/kfir-contributes/lark/commit/390a7d07335ee9424f10b44a0e5382186d175d48). The focused patch preserves its parse counts and leaves token filtering to a separate proposal. Open **Lark** and select **Two rules**. Toggle a letter. The highlighted path changes and the visible tree stays the same. Select **Both** to add an empty alternative to those two rules.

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

The last alternative calls the same rule at the same input position. There are also two ways to get the first `A`, directly or after an empty match. The [revised compiler](https://github.com/kfir-contributes/lark/blob/82cdb472e72e34cef4598ae6a72c9ba8cbfdf472/lark/load_grammar.py#L369-L440) removes the explicit empty choice from the part it repeats. For `(A?)*` and `(A?)+` the resulting rules are equivalent to the following.

```text
group → positive | empty
positive → A | positive A
```

Every nonempty sequence has a final letter. The letters before it are either absent or form another positive sequence. There is exactly one way to generate the empty sequence. The plus can also match an empty string because one occurrence of `A?` can itself be empty.

The compiler [looks up the original expression](https://github.com/kfir-contributes/lark/blob/82cdb472e72e34cef4598ae6a72c9ba8cbfdf472/lark/load_grammar.py#L249-L265) and simplifies a copy on a cache miss. The outer choice gets its own generated rule. That way, two [different aliases](https://github.com/kfir-contributes/lark/blob/82cdb472e72e34cef4598ae6a72c9ba8cbfdf472/tests/test_parser.py#L601-L612) still give two different results on empty input.

## When the default answer changed

A caller that asks for a single answer can depend on which tree wins a tie. This [regression test](https://github.com/kfir-contributes/lark/blob/0d1919c4689c1753b2262382cf87316b4a309c90/tests/test_parser.py#L543-L553) lets two rules read the same letter.

```lark
start: (A?)* (y?)*
y: A
A: "a"
```

A single `a` can belong directly to the start rule or sit inside a `y` node. Both readings are valid. The second changes what an application sees when it walks the tree.

| Compiler | Default result | All results with `ambiguity="explicit"` |
| --- | --- | --- |
| [Upstream](https://github.com/kfir-contributes/lark/commit/70bc2f773a047b2212e5af45771e9852b07e73f3) | Token | Four copies of each reading |
| [Earlier patch](https://github.com/kfir-contributes/lark/commit/82cdb472e72e34cef4598ae6a72c9ba8cbfdf472) | Node containing the token | One of each |
| [Current patch](https://github.com/kfir-contributes/lark/commit/0d1919c4689c1753b2262382cf87316b4a309c90) | Token | One of each |

Moving the empty choice changed the order of the generated rules. The [current compiler](https://github.com/kfir-contributes/lark/blob/0d1919c4689c1753b2262382cf87316b4a309c90/lark/lark.py#L494-L499) removes empty steps only when Earley is asked to keep the alternatives, through `explicit` or `forest`. The default resolver keeps the original grammar. The same decision applies when reconstructing a tree.

All three lexers reproduced both failures and passed the new test. The [project suite](https://github.com/kfir-contributes/lark/actions/runs/49093751163) passed on ten Python configurations. The [type and formatting checks](https://github.com/kfir-contributes/lark/actions/runs/49093751145) and [coverage runs](https://github.com/kfir-contributes/lark/actions/runs/49093751100) passed too.

To try the regression from a clean directory, run the following commands with Python 3.12 and Git.

```sh
git clone --single-branch --branch fix/earley-explicit-repetitions https://github.com/kfir-contributes/lark.git lark-current
(
  cd lark-current &&
  git checkout --detach 0d1919c4689c1753b2262382cf87316b4a309c90 &&
  python -B -m unittest tests.test_parser -k test_repeated_optional_default_choice
)
```

**Limit.** A repeated group that can emit a placeholder without consuming text can have infinitely many visible trees. For example, `((x?)* [y])*` can add another missing value at every empty step. Upstream and the patch can return different finite subsets in explicit mode. This patch does not define a general policy for such grammars.

## Separating two fixes

[Issue #1436](https://github.com/lark-parser/lark/issues/1436) concerns a repetition that can loop without reading a letter. A different defect changes which letters reach the tree. [vera-rubin’s earlier PR #1678](https://github.com/lark-parser/lark/pull/1678) addresses that second problem.

An [experimental version](https://github.com/kfir-contributes/lark/commit/390a7d07335ee9424f10b44a0e5382186d175d48) on this fork changed both the repeated step and the cache key. The [focused patch](https://github.com/kfir-contributes/lark/compare/70bc2f773a047b2212e5af45771e9852b07e73f3...82cdb472e72e34cef4598ae6a72c9ba8cbfdf472) preserves the original cache lookup. It changes how the compiler builds the repeated step and its outer empty choice. Each proposal can be reviewed independently.

The [four-way comparison on the earlier patch](https://github.com/kfir-contributes/lark/actions/runs/49060215648/job/150909768895) starts with [the same upstream commit](https://github.com/lark-parser/lark/commit/70bc2f773a047b2212e5af45771e9852b07e73f3) each time. For the two rows involving #1678 it applies [that proposal at `9ca7e7b`](https://github.com/lark-parser/lark/commit/9ca7e7b88702e48fd45c3f94087789f58462f2ed) in the test environment. The focused patch contains no code from #1678.

| Changes applied to upstream | Correct parse counts out of 13,716 | Correct token outputs out of 3,492 |
| --- | ---: | ---: |
| Neither | 10,287 | 2,808 |
| Token filtering only, #1678 | 10,287 | 3,492 |
| Repetition only, this patch | 13,716 | 2,808 |
| Both | 13,716 | 3,492 |

An unchanged total could hide a new error offset by an old one disappearing. The [runner](https://github.com/kfir-contributes/lark/blob/d9dba641e6778463e9f710c7a37885a9d510f91f/.github/check_scope.py) hashes the ordered inputs and token trees. That digest stayed identical when the repetition fix was added to either starting point. The digest of the LALR rules and 48,400 input outcomes matched across all four runs.

In that comparison the same 57 assertions failed on upstream and on upstream with #1678 alone. All 22 focused tests passed with the repetition fix. All 52 tests from the two sets passed together. The remaining **684 token mismatches** on the focused branch are an explicit limit of its scope. The viewer’s **Tokens** panel shows the broader experiment.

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

The LALR parser needs to see what follows the first `a` to distinguish `ab` from `ac`. With the single helper, shifting that first letter committed it to the `A C` branch. It rejected `ab` and `aab`. The [new test](https://github.com/kfir-contributes/lark/blob/82cdb472e72e34cef4598ae6a72c9ba8cbfdf472/tests/test_parser.py#L70-L82) checks all four strings. The revised compiler applies the change only to Earley and preserves the existing LALR rules.

Another test uses `start: (item?)*` with an [empty named rule](https://github.com/kfir-contributes/lark/blob/82cdb472e72e34cef4598ae6a72c9ba8cbfdf472/tests/test_parser.py#L589-L595) called `item`. Skipping it produces no children. Matching it produces a visible `item` node, even on empty input. The revised grammar keeps both outcomes.

The [earlier regression run](https://github.com/kfir-contributes/lark/actions/runs/49053879638) compares five versions of the broader experiment. The first 16 tests cover parse counts, the shared prefix and the visible empty node. Three more check token visibility and three check nested repetitions. Each of the latter sets runs on three lexers. Failures include individual subtests.

| Version | What the tests caught |
| --- | --- |
| [Original](https://github.com/lark-parser/lark/commit/70bc2f773a047b2212e5af45771e9852b07e73f3) | 24 failed assertions, including duplicate optional parses |
| [First attempt](https://github.com/kfir-contributes/lark/commit/528cb38769dc6283b5275d038e03b283250ac12a) | Three failures for the missing named node and two LALR errors |
| [Earley revision](https://github.com/kfir-contributes/lark/commit/14b126b71099959fdf9abbb1853bb470d97d5979) | Passed the original 16 tests but failed all 18 new token cases |
| [Revised cache key](https://github.com/kfir-contributes/lark/commit/f52c0fc43a1ff39622210acc8ecab521a435d507) | All 19 tests passed. Nested groups exposed 15 more failing assertions. |
| [Nested repetitions](https://github.com/kfir-contributes/lark/commit/390a7d07335ee9424f10b44a0e5382186d175d48) | All 22 focused tests passed. The full run recorded 1,360 tests with 148 skips. |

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

| Declaration order | Original | Earlier patch | Broader experiment |
| --- | --- | --- | --- |
| Left first | a · b | a · a | a · b |
| Right first | a · b | b · b | a · b |

Removing the empty step exposed a shared repetition. Lark compares terminals by name and kind. That is enough to recognize the same language, but the cached rule also determines which children survive. The first declaration supplied both rules’ output choices. The [experimental key](https://github.com/kfir-contributes/lark/blob/390a7d07335ee9424f10b44a0e5382186d175d48/lark/load_grammar.py#L249-L260) includes the ordered filter flags for Earley. The [experimental test](https://github.com/kfir-contributes/lark/blob/390a7d07335ee9424f10b44a0e5382186d175d48/tests/test_parser.py#L561-L574) also covers rules marked with `!`, which keep their literals.

The [focused test](https://github.com/kfir-contributes/lark/blob/82cdb472e72e34cef4598ae6a72c9ba8cbfdf472/tests/test_parser.py#L566-L576) keeps both declaration orders above. Both still produce `a · b` because the two original expressions differ. If they already shared a cache key before the change, the focused patch leaves that behavior alone.

In the [viewer](lab/README.md), open **Lark → Tokens**. Change the rule order, then make both rules keep the same letter. The earlier bug disappears until the rules differ again. The [saved trees](lab/data/token-trees.json) cover all 16 pairs of choices in both orders. Each result comes from [running the parser](parse-tokens.py) with all three Earley lexers.

| Correct token output | Original | Earlier patch | Broader experiment |
| --- | ---: | ---: | ---: |
| One terminal, nine forms on each side | 2,376 / 2,916 | 1,440 / 2,916 | 2,916 / 2,916 |
| Two terminals, all 16 combinations of retained letters | 432 / 576 | 144 / 576 | 576 / 576 |

The one-terminal set varies the declaration order, lexer, input length and how a rule keeps a literal. The two-terminal set varies the repetition form and checks the actual letters. Counting children alone would miss the swap in the example.

The focused patch covers explicit empty alternatives and [nested repetitions](#why-order-changes-the-count) in Earley. The compiler leaves a repeated step unchanged if that step directly contains a bracket placeholder such as `[A]`. The [nested case](#when-the-default-answer-changed) has a separate limitation. A general analysis of rules that can match empty input through other named rules is outside the patch.

## Check the counts independently

The [Python checker](https://github.com/kfir-contributes/lark/blob/d9dba641e6778463e9f710c7a37885a9d510f91f/.github/check_repetitions.py) specifies the nonempty pieces for each example separately. For `A? B?`, the pieces are `a`, `b` and `ab`. The string `ab` therefore has two valid decompositions, a single piece or two pieces.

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
| Project checks on the fork | [10 Python configurations](https://github.com/kfir-contributes/lark/actions/runs/49061086040) and [type and formatting checks](https://github.com/kfir-contributes/lark/actions/runs/49061085978) passed |

The 127 strings cover every string of up to six characters over `a` and `b`. The LALR compatibility check compares each compiled grammar on every string of up to four characters over `a`, `b` and `c`. The diagram uses a separate experiment with up to eight distinct letters. These are bounded checks.

## Counting parses without listing them

Give the grammar `(_left | _right | )*` a string of 1,024 copies of `a`. Both named rules consume one `a`. Each letter gives two choices, so skipping empty iterations leaves exactly **2<sup>1024</sup> derivations**. Writing that number takes 309 decimal digits.

Lark can return a shared parse forest. This graph stores common subtrees once. The [counter](https://github.com/kfir-contributes/lark/blob/d9dba641e6778463e9f710c7a37885a9d510f91f/.github/check_forests.py) walks it from the leaves up.

- A token or an empty production contributes one way to match.
- Add counts at a symbol because its alternatives are separate choices.
- Multiply counts within a production because each child needs a match.

For example, two letters give `(1 + 1) × (1 + 1) = 4`. The counter computes each node’s result once and uses exact integers. A cycle prevents a bottom-up evaluation. The test reports it separately.

On the original revision, 411 grammar, input and lexer combinations produced cyclic forests. On the patch, [all 411 counts matched](https://github.com/kfir-contributes/lark/actions/runs/49060215648). Each lexer represented the 1,024-letter example in **13,312 nodes**. Another 111 controls passed on both versions. In 189 small cases the counter agreed with an explicit enumeration of the patched parser’s trees.

The checks include two independent counting problems. If a step takes one or two letters, the final step leaves either one or two fewer letters. Adding those counts gives the Fibonacci recurrence. If three groups divide a run of `n` letters and each group may be empty, choosing two separators among `n + 2` positions gives `(n + 2)(n + 1)/2` splits.

## Why order changes the count

Try **Lark → Groups** in the [viewer](lab/README.md). Within a group, letters can repeat or be skipped, but the order must stay alphabetical. Count only groups that consume input. The word `ab` can stay together or split as `a | b`. Press **Reverse**. Now `ba` must split as `b | a`.

| Input | Earlier patch | New patch | Why |
| --- | ---: | ---: | --- |
| `ab` | 3 | 2 | The single gap can split or stay together. |
| `ba` | 2 | 1 | Going from `b` back to `a` forces a new group. |
| `aabc` | 6 | 8 | Each of three gaps offers two choices. |
| `abcba` | 4 | 4 | Two gaps force a break and two allow a choice. |

The earlier revision recognized a directly written empty choice. It missed one hidden behind a generated rule. For example, in `((A?)*)*` the outer loop can take an entire inner repetition without consuming a letter. This creates a cycle in the parse forest. Cutting off the cycle during tree construction can give too many or too few results.

The [compiler](https://github.com/kfir-contributes/lark/blob/82cdb472e72e34cef4598ae6a72c9ba8cbfdf472/lark/load_grammar.py#L369-L440) records the nonempty part of each optional repetition it creates. For two such groups, `P? Q?`, a positive match has exactly two cases. Either `P` matches and `Q` is optional, or only `Q` matches. Reusing that result as the prefix for the next group keeps the generated rule size linear in the number of adjacent helpers. With 120 and 240 copies of `(A?)*` inside an outer star, the right sides of the generated rules contain 366 and 726 symbols respectively.

The [regression test](https://github.com/kfir-contributes/lark/blob/82cdb472e72e34cef4598ae6a72c9ba8cbfdf472/tests/test_parser.py#L543-L564) checks that three letters in `((A?)*)*` still have four groupings. A separate check exercises the three-letter alphabet used in the viewer.

```python
from lark import Lark
from lark.visitors import CollapseAmbiguities

grammar = """
    start: ((A?)* (B?)+ (C?)*)+
    A: "a"
    B: "b"
    C: "c"
"""
parser = Lark(grammar, parser="earley", ambiguity="explicit")
for word in ("ab", "ba", "aabc", "abcba"):
    choices = sum(left <= right for left, right in zip(word, word[1:]))
    trees = CollapseAmbiguities().transform(parser.parse(word))
    assert len(trees) == 2 ** choices
    assert all("".join(tree.children) == word for tree in trees)
```

Across the [363 nonempty words](lab/data/group-counts.json) of up to five letters, the earlier parser returned too many results for 145, too few for 102 and the expected number for 116. The revised parser matched all 363 on three lexers. The [TypeScript model](lab/src/derivations.ts) assigns one bit to each optional break. Its [independent test](lab/test/derivations.test.mjs) tries every valid first group and repeats that search on the remaining letters. The two methods agreed on **2,161 groupings**.

The broader [nested check](https://github.com/kfir-contributes/lark/blob/40da0d98096cc9fed89c49b2c4c18c1f5d3c282e/.github/check_nested.py) varies the depth, operator, number of groups and lexer. The previous revision produced 2,964 cyclic forests and passed 150 controls. The [new run](https://github.com/kfir-contributes/lark/actions/runs/49053879638/job/150889105884) matched **3,114 of 3,114** expectations, including cases where input must be rejected. The focused patch also passed all 3,114 checks. With both proposals applied, [3,375 additional checks](https://github.com/kfir-contributes/lark/actions/runs/49060215648/job/150909768895) covered token visibility, offsets and aliases in 15,948 trees.

## Why the limit of 50 mattered

For `(A~0..49)*`, the input `aaa` can split as `aaa`, `a | aa`, `aa | a` or `a | a | a`. Raising the maximum from 49 to 50 cannot change those four choices. The [first focused patch](https://github.com/kfir-contributes/lark/commit/28a4de40ce59fba084644d07a1566fd6d62d29ad) returned eight.

At 50, Lark switches from listing each allowed length to combining smaller rules. The rule for the lower bound contributes zero copies. The remaining range can also disappear. The old loop could take both without reading a letter.

The [new code](https://github.com/kfir-contributes/lark/blob/82cdb472e72e34cef4598ae6a72c9ba8cbfdf472/lark/load_grammar.py#L282-L341) keeps the smaller range’s nonempty alternatives and every choice that takes a full block. It can use those same rules in a loop without reintroducing the empty case. A maximum of one million took **93 productions with 269 symbols**.

A longer input checks the exact boundary. There are 50 gaps between 51 letters. Without a cap, making a cut or leaving each gap alone gives 2<sup>50</sup> groupings.

| Maximum length | Which groupings no longer fit | Exact count |
| ---: | --- | ---: |
| 49 | A single group of 51, plus the splits 50 + 1 and 1 + 50 | 1,125,899,906,842,621 |
| 50 | Only the single group of 51 | 1,125,899,906,842,623 |
| 51 | None | 1,125,899,906,842,624 |

The [independent counter](https://github.com/kfir-contributes/lark/blob/d9dba641e6778463e9f710c7a37885a9d510f91f/.github/check_ranges.py) adds the counts for all prefixes left by a legal last group. The parse forest for a cap of 50 represented the answer in **10,505 nodes**.

| Revision | Correct forest counts | Cyclic forests |
| --- | ---: | ---: |
| Upstream | 0 | 904 |
| First focused patch | 421 | 483 |
| [Revised patch](https://github.com/kfir-contributes/lark/commit/82cdb472e72e34cef4598ae6a72c9ba8cbfdf472) | 904 | 0 |

[The comparison](https://github.com/kfir-contributes/lark/actions/runs/49060215648/job/150909768895) includes 540 checks against explicitly expanded trees. Another 66 checks verify both names on empty input and test the upper bound, including rejection one letter past it.

Building a second range from 1 to the maximum gave the right counts but caused rules to share the wrong token settings. The [regression test](https://github.com/kfir-contributes/lark/blob/82cdb472e72e34cef4598ae6a72c9ba8cbfdf472/tests/test_parser.py#L578-L581) reads `a-aa` and keeps only the first `a`. The revised implementation reuses the original blocks. Across 336 additional grammar cases, the ordered token text and positions stayed identical, including 144 existing mismatches. Applying #1678 separately resolved those mismatches.

## When a single letter has 117 parses

The [focused patch](https://github.com/kfir-contributes/lark/commit/82cdb472e72e34cef4598ae6a72c9ba8cbfdf472) handles a group of up to 50 letters. Make the letter itself optional, as in `(A?)~0..50`, and one `a` still yields **117 copies**. The compiler breaks the range into smaller rules. A block meant to account for several letters can itself match nothing, giving the parser many ways to place the same letter.

A [separate fork experiment](https://github.com/kfir-contributes/lark/commit/ec92a014b4d13f21605367bf71de2866e75f0aa2) takes the empty choice out of each slot. The expression `(A?)~50` specifies 50 slots, each of which can be empty. The compiler can count occupied slots from zero to 50. One `a` now has one parse. Fifty letters fit and the parser rejects 51.

Try `start: item~0..50` with `item: A?`. The answer changes. An empty item leaves a node in the tree. With three items, the letter can occupy the first, second or third. Across lengths one through 50, that gives 1 + 2 + … + 50 = **1,275 different trees**. The [control](https://github.com/kfir-contributes/lark/blob/90e6c46571e6d317d816d9896409ba00702a5f0c/.github/check_atoms.py) verified the length and occupied position of every tree before and after the change.

### A count you can check by hand

One [example from Lark #190](https://github.com/lark-parser/lark/issues/190) repeats the ordered fields `a? b? c? d?` between one and 100 times. Try `aab`. The second `a` has to start another block. The `b` can follow it or start another block, so there are two readings, `a | ab` and `a | a | b`.

Wrap that expression in `*` and a gap can also start an entirely new group of blocks. There are now two choices at the first gap and three at the second, for **six** readings. For words too short to reach the cap, multiply the choices at each gap to get the expected count.

The [independent run](https://github.com/kfir-contributes/lark/actions/runs/49069263581) tried every word of up to five letters over this alphabet, three lexer modes and three ways to repeat the expression. All **12,285** counts agreed. It also checked 3,295 cases for an optional letter and 108 cases for token text and positions. All [ten Python configurations](https://github.com/kfir-contributes/lark/actions/runs/49069263611) passed the project tests.

The check for `(A?)~49` hit its 5,000-visit budget in the original simplifier. The experiment needed 157 visits for that grammar. Long sequences of independent optional fields can still be expensive to compile.

## Reproduce the measurements

From the root of this portfolio, with Git and Python 3.12 available, run the following commands. This first run reproduces the viewer’s broader experiment. The comparison script verifies the source revisions and checker digests. It loads each library in a separate process, replays the nested check and compares 48 direct counts, 96 token trees and [726 grouping counts](lab/test/group-counts.py). It also compares digests of the LALR rules, positions and results. It leaves the checkout unchanged.

```sh
git clone --single-branch --branch ci/check-repetition-parses https://github.com/kfir-contributes/lark.git lark-review
python -I -B walkthroughs/replay-parses.py lark-review
```

To reproduce the four-way study’s earlier focused patch in Bash, use the same clone. The [workflow](https://github.com/kfir-contributes/lark/blob/d9dba641e6778463e9f710c7a37885a9d510f91f/.github/workflows/tests.yml) also shows how the two snapshots involving #1678 and the earlier range implementation were assembled.

```sh
work=$(mktemp -d)
mkdir "$work/before" "$work/focused"
git -C lark-review archive 70bc2f773a047b2212e5af45771e9852b07e73f3 lark | tar -x -C "$work/before"
git -C lark-review archive d9dba641e6778463e9f710c7a37885a9d510f91f lark .github | tar -x -C "$work/focused"
python -IB "$work/focused/.github/check_scope.py" "$work/before" upstream
python -IB "$work/focused/.github/check_scope.py" "$work/focused" repetition
```

To check the experiment with optional slots, continue in the same shell. The control stops large expansions after 5,000 visits to the simplifier.

```sh
mkdir "$work/atoms"
git -C lark-review archive 90e6c46571e6d317d816d9896409ba00702a5f0c lark .github | tar -x -C "$work/atoms"
python -IB "$work/atoms/.github/check_atoms.py" "$work/before" --before
python -IB "$work/atoms/.github/check_atoms.py" "$work/atoms"
```

[Replay script](replay-parses.py) · [Saved counts](lab/data/parse-counts.json) · [Figure source](parse-plot.mjs) · [Interactive model](lab/src/derivations.ts) · [Route tests](lab/test/derivations.test.mjs)
