# A sorting cycle hidden inside three strings

In [math.js #3855](https://github.com/josdejong/mathjs/issues/3855#issuecomment-7320209393), a maintainer asked for a failure of transitivity where each pair still gives opposite signs when reversed. Here is one in math.js 15.3.0.

After the [six comparisons were posted](https://github.com/josdejong/mathjs/issues/3855#issuecomment-7653089561), [gwhitney updated the report](https://github.com/josdejong/mathjs/issues/3855#issuecomment-7656102236) to capture this separate failure. The example gives a future replacement a concrete case to check.

| Left | Right | `compareNatural(left, right)` | Reverse |
| --- | --- | ---: | ---: |
| `"0.5"` | `"1e-7"` | −1 | +1 |
| `"1e-7"` | `"1e-6"` | −1 | +1 |
| `"1e-6"` | `"0.5"` | −1 | +1 |

Each row says the left value comes first. Follow the three rows and you end up back at the starting value. No linear ordering can satisfy all three. This is a [transitivity failure](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/sort#description) even though all three pairs pass the sign-reversal test.

## Why these values?

[math.js delegates string comparisons](https://github.com/josdejong/mathjs/blob/v15.3.0/src/function/relational/compareNatural.js#L140-L142) to `javascript-natural-sort`. In version 0.7.1 the dependency keeps a token starting with zero as text. The other two strings become numbers. A mixed pair gets compared as text.

The example straddles the [JavaScript decimal formatting boundary](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Number/toString#description).

- `String(1e-7)` is `"1e-7"`, which sorts after `"0.5"` as text.
- Numerically, `1e-7` is less than `1e-6`.
- `String(1e-6)` is `"0.000001"`, which sorts before `"0.5"` as text.

Choosing how to compare a value based on its partner creates the cycle. A replacement comparator needs to handle this case even if every pair already reverses correctly.

## Reproduce it

From a checkout of this repository, use Node.js 24 or later.

```sh
cd walkthroughs/natural-order
npm ci --ignore-scripts
npm test
```

The [example](example.ts) searches sixteen strings, prints all six comparisons for the cycle it finds, and checks a numeric ordering of the same inputs as a control. The dependency version is pinned so the failure stays reproducible if upstream changes.

## Does changing the text comparison fix every cycle?

The [mixed-type experiment](mixed.md) replaces just the text comparator in memory. The string cycle goes away. A cycle involving `3n`, `false` and `1` remains. The same test command runs both versions and checks which comparisons change when the two numeric types stay together.

## Check the checker

The [TypeScript search](cycle.ts) asks the comparator about each pair in both directions. It adds a directed edge only when one comparison is negative and the reverse is positive. A path of two edges with a third edge back to the start gives the three values.

For testing a candidate replacement, the [total preorder checker](audit.md) also finds inconsistent ties and returns a concrete witness. It uses linear auxiliary space and agrees with a direct oracle on 78,732 small comparison tables.

For `n` samples, building the graph takes `n(n − 1)` comparator calls and at most quadratic storage. Looking for a triangle can take cubic time, with no further comparator calls. This is intended for small, targeted inputs. Finding no triangle establishes only that the sampled graph contains no strict three-way cycle.

The [tests](cycle.test.ts) cross-check the search against direct enumeration on all 4,096 tables formed by giving each of six pairs one of four states. A pair can point either way, tie, or give a negative result in both directions. The tests also check non-unit comparison results and invalid comparisons.
