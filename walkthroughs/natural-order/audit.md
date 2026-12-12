# Checking a comparator that allows ties

[Implementation](audit.ts) · [Exhaustive tests](audit.test.ts) · [The math.js example](README.md)

A sorting function can pass every sign-reversal check and still have no consistent answer. The [three-string cycle](https://github.com/josdejong/mathjs/issues/3855#issuecomment-7653089561) is one way this happens. There is another way that a search for strict cycles can miss.

Suppose a scoring function calls two integer scores tied when they differ by at most one.

```ts
import { auditOrder } from "./audit.ts";

const scores = [0, 1, 2];
const result = auditOrder(scores, (a, b) => Math.abs(a - b) <= 1 ? 0 : a - b);
// { ok: false, kind: "transitivity", indices: [2, 1, 0] }
```

The comparator says 2 ties 1 and 1 ties 0, but 2 ranks above 0. A strict triangle search sees only one strict pair. A verifier should still be able to hand back three inputs that demonstrate the problem.

## Contract

The checker tests whether a deterministic comparator defines a **total preorder** on the sample. Define `a ≤ b` to mean `compare(a, b) ≤ 0`. Equal positions may belong to the same group even when the objects are distinct.

- A self-comparison must return zero. Either sign of zero denotes a tie. The checker uses the sign of other numeric results, including infinities, and reports `NaN` as invalid. Exceptions from the comparator propagate to the caller.
- Reversing a pair must reverse the sign. Ties must work in both directions.
- If `a ≤ b` and `b ≤ c`, then `a ≤ c`.

On success the result contains ordered groups of input positions. Original order is preserved within each group. On failure, the indices identify a nonnumeric sign, a nonzero diagonal, a pair with inconsistent reverse signs or a triple that violates the last rule. Positions let a caller recover the exact objects even when their printed values are identical.

## Why a single pass over pairs suffices

After each insertion the processed positions are partitioned into ordered tie groups. The empty prefix satisfies this invariant. When a new position `x` arrives, first check its self-comparison. Then compare `x` with each earlier position in both directions. After validating the signs, consider the sequence of signs of `compare(old, x)` in group order.

1. **Members of one group must agree.** If two tied members have different signs, call them `low` and `high` in increasing sign order. When `low < x`, we have `x ≤ high ≤ low` but `x > low`. Otherwise `low = x` and `high > x`, so `high ≤ low ≤ x` fails. In either case the conflicting indices give a witness.
2. **Groups must admit one insertion point.** The signs must consist of negative groups, at most one zero group and then positive groups. Once a group `A` has sign zero or positive, any later group `B` with sign zero or negative gives `B ≤ x ≤ A` even though `B > A`.

If both checks pass, insert `x` before the first positive group or append it to the zero group. The new order agrees with every comparison just checked. All earlier comparisons retain their order, so the invariant holds for the longer prefix.

A successful run on `n` positions makes exactly `n²` calls, counting the diagonal. Group scans and array insertions take quadratic time in total, with **linear auxiliary space**. The verifier does not build a comparison matrix. Failures can stop the scan early.

## Checking the verifier

The [test oracle](audit.test.ts) evaluates the contract directly over triples. It also checks each reported witness against the original table and reconstructs every pair relation from successful groups.

| Exhaustive family | Tables | Valid orders |
| --- | ---: | ---: |
| All signs on a 3 × 3 table, including the diagonal | 19,683 | 13 |
| Five positions, zero diagonal and opposite signs on reversal | 59,049 | 541 |

The first count is `3⁹`. The second is `3¹⁰`, one of three signs for each of ten unordered pairs. Both families include ties.

Run from this directory with Node.js 24 or newer.

```sh
npm ci --ignore-scripts
npm test
```

This is a finite check. It assumes deterministic comparisons and only covers the supplied positions. It cannot establish the intended order of arbitrary filenames, dates or scientific notation. The [strict cycle finder](cycle.ts) remains useful when a table already has a bad pair and the question is whether a separate, fully sign-reversing triangle also exists.
