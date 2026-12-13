# How can 46 grammar rules describe 4,096 inputs?

**Python · tested fork experiment** · [Lark #190](https://github.com/lark-parser/lark/issues/190) · [Compiler change and tests](https://github.com/kfir-contributes/lark/compare/70bc2f773a047b2212e5af45771e9852b07e73f3...f1460df0f2c313a60fe3930372f1d45121e4b85b) · [Comparison log](https://github.com/kfir-contributes/lark/actions/runs/49082741914/job/150981211356) · [Ten Python configurations](https://github.com/kfir-contributes/lark/actions/runs/49082741834)

Imagine a record with twelve optional fields in a fixed order. Writing out every possible record gives 4,096 alternatives before the parser reads its first character. The fork shares the ends of those alternatives. On the example from #190, both Earley and LALR went from **4,108 compiled rules to 46**.

Try **Lark → Fields** in the [offline viewer](lab/README.md). Choose **None**, then select A, C and L. The input is `ACL`. C starts at offset 1 because B is absent. Switch off A and C moves to offset 0. A smaller grammar still has to report that change.

## Count the rules

The issue uses one named rule for each letter. For example, `a` matches the literal `"A"`. Here is a short way to build the full grammar and inspect a result in either checkout.

```python
from string import ascii_lowercase
from lark import Lark

names = ascii_lowercase[:12]
grammar = "start: " + " ".join(x + "?" for x in names)
grammar += "".join(f'\n{x}: "{x.upper()}"' for x in names)
for engine in ("earley", "lalr"):
    parser = Lark(grammar, parser=engine, propagate_positions=True)
    fields = parser.parse("ACL").children
    spans = [(str(x.data), x.meta.start_pos, x.meta.end_pos) for x in fields]
    assert spans == [("a", 0, 1), ("c", 1, 2), ("l", 2, 3)]
    print(engine, len(parser.rules), spans)
```

| Optional fields | Valid inputs | Original rules | Fork rules |
| ---: | ---: | ---: | ---: |
| 8 | 256 | 264 | 264 |
| 9 | 512 | 521 | 34 |
| 10 | 1,024 | 1,034 | 38 |
| 12 | 4,096 | 4,108 | 46 |

The original builds one start alternative for every selection, plus the twelve named rules. The experiment leaves up to 256 alternatives inline. At nine eligible fields it starts building from the right.

Take a field `H` and a **nonempty** suffix `T`. Every nonempty result belongs to exactly one row for these distinct letters.

| Current field | Later fields | Production | Example for H = J and later fields K, L |
| --- | --- | --- | --- |
| Present | At least one | `H T` | `JKL` |
| Present | None | `H` | `J` |
| Absent | At least one | `T` | `KL` |

The last field already has a rule. Each of the other eleven fields adds three choices. The start rule alone permits the whole record to be empty. That gives **12 + 11 × 3 + 1 = 46**. Counting symbols on the right of those rules gives 56, down from 24,588.

With `[field]`, an absent field can leave a `None` slot. With `field?`, it disappears. The compiler carries that slot count separately so absent suffixes do not lose placeholders. It hides helper nodes from transformer callbacks and respects position filters.

## What broke in the first version

Matching the same strings was insufficient. [Two regression tests](https://github.com/kfir-contributes/lark/commit/f1460df0f2c313a60fe3930372f1d45121e4b85b) pass on the original, fail on the earlier optimization and pass on the guarded version.

- **An application changed a token after compilation.** It turned A into `/a+/` while B still matched a single `a`. On `aac`, Earley with `dynamic_complete` could use one `a` each for A and B, or both for A. The earlier optimization changed the default from `A B C` to `A C`. The guard keeps the existing choice.
- **An ignored token could also be a field.** With `%ignore A`, the old parser exposed two readings of `aac`. The optimization exposed a third reading with A at offset 0. A client enumerating alternatives could observe the extra result.

The fork limits the change to a single start production without rule priority. It checks the literal values behind direct tokens and simple named fields. Repeated literals, competing prefixes, regex fields, global regex flags, terminal edits, ignore rules and raw parse forests stay on the original path. A production called from another rule also stays there, since extra reductions can break ambiguity ties.

**One limit remains visible at 64 fields.** For direct optional terminals the fork builds 190 productions with either `?` or brackets. The bracket version still stores 2,269 entries in its placeholder masks. A linear rule count alone cannot establish linear memory usage or faster parsing.

[What happened when the parser was reused?](field-shapes/README.md) Splitting the grammar into halves reduced the 64-field masks to 574 entries. In a separate twelve-field test the smaller grammar won at 1,000 records and the original won at 200,000. All six paired runs agreed on which version was faster at each size.

## Reproduce the checks

The [comparison script](https://github.com/kfir-contributes/lark/blob/de29e709e8d115ba75d542e7729cbfe4811ccce3/.github/check_fields.py) runs in two fresh Python processes. The verification branch adds a workflow and the script. Its parser source matches the [tested revision](https://github.com/kfir-contributes/lark/tree/f1460df0f2c313a60fe3930372f1d45121e4b85b).

Run these commands in an empty directory with Git, Python 3.10 or newer, and a POSIX shell. Use `python3` if that is your Python 3 command. The original compiler takes longer on the twelve-field example.

```sh
set -eu
git clone --single-branch --branch ci/check-optional-fields --depth 5 https://github.com/kfir-contributes/lark.git checked
cd checked
git checkout --detach de29e709e8d115ba75d542e7729cbfe4811ccce3
mkdir ../original
git archive 70bc2f773a047b2212e5af45771e9852b07e73f3 lark | tar -x -C ../original
python -IB .github/check_fields.py ../original --before > ../before.log
python -IB .github/check_fields.py . > ../after.log
grep '^Named fields' ../before.log ../after.log
grep '^Digest ' ../before.log > ../before.txt
grep '^Digest ' ../after.log > ../after.txt
diff -u ../before.txt ../after.txt
```

The rule counts change. The eight digest lines match. For twelve fields, each engine checks 4,096 valid inputs, 24,576 field spans and all 78 repeated or reversed pairs. A digest records names and half-open offsets in selection order, so swapping two fields or moving a span changes it.

The [viewer model](lab/src/fields.ts) recognizes this one ordered language. Its [tests](lab/test/fields.test.mjs) construct every nonempty suffix independently, then compare the model with [saved parser results](lab/data/optional-fields.json). The [Python replay](lab/test/fields.py) checks every width from one through twelve. Per engine and revision that covers 8,190 selections, 45,057 spans and 364 rejected pairs.

## Related work

[AnshulBhati01’s earlier proposal](https://github.com/lark-parser/lark/pull/1692) explored a broader way to share optional fields. That PR closed without a merge. This fork tests a narrower case from #190. It does not address the [Hive grammar in #506](https://github.com/lark-parser/lark/issues/506). The [separate repetition patch](repeated-optionals.md) addresses a different question about when an empty step should count as a parse.
