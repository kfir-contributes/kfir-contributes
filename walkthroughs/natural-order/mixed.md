# A sorting cycle without strings

[Reproduction](dispatch.ts) · [Small comparator](mixed.ts) · [Tests](mixed.test.ts) · [String example](README.md)

In math.js 15.3.0, try to place three JavaScript values in order. The `n` in `3n` makes it a BigInt. The middle entry is a Boolean.

| Left | Right | `compareNatural` | Reverse | Deciding comparison |
| --- | --- | ---: | ---: | --- |
| `3n` | `false` | −1 | +1 | `bigint` comes before `boolean` |
| `false` | `1` | −1 | +1 | `boolean` comes before `number` |
| `1` | `3n` | −1 | +1 | 1 is less than 3 |

The first two rows require `3n` to precede `1`. The third row requires the opposite. Reversing each pair gives the correct sign every time. A test that examines only pairs misses the failure.

## Is the text comparator responsible?

The [dispatch code](https://github.com/josdejong/mathjs/blob/b4e83bebb5411630b2278fb9e4737f1999e693ae/src/function/relational/compareNatural.js#L95-L120) compares two numeric types by value. It compares a Boolean with a numeric value by type name. The distinction matters when evaluating replacements for the text comparator in [math.js #3855](https://github.com/josdejong/mathjs/issues/3855).

The [experiment](dispatch.ts) runs in two fresh Node processes. The first imports math.js as installed. The second intercepts just the import of `javascript-natural-sort` by `compareNatural` and substitutes ordinary lexical order. It checks that exactly one import changed and that the order of `"10"` and `"2"` flipped. The installed files stay untouched.

| Inputs | Original | Lexical comparison |
| --- | --- | --- |
| `"0.5"`, `"1e-7"`, `"1e-6"` | Cycle | Consistent |
| `3n`, `false`, `1` | Cycle | Cycle |
| `bignumber(23)`, `unit("100cm")`, `22` | Cycle | Cycle |

The last row illustrates a compatibility decision. [Existing tests](https://github.com/josdejong/mathjs/blob/b4e83bebb5411630b2278fb9e4737f1999e693ae/test/unit-tests/function/relational/compareNatural.test.js#L108-L114) put a unit after a BigNumber and before a number. If that position depends only on types, the unit must come between *every* BigNumber and *every* number. Pick a BigNumber of 23 and a number of 22. Value order now requires 22 to precede 23. No consistent ordering can keep both rules in that form.

## Which comparisons have to change?

For this example, keep just Booleans, BigInts and finite JavaScript numbers. Preserve the [Boolean-versus-number examples](https://github.com/josdejong/mathjs/blob/b4e83bebb5411630b2278fb9e4737f1999e693ae/test/unit-tests/function/relational/compareNatural.test.js#L87-L92), and keep [BigInt first at equal numeric value](https://github.com/josdejong/mathjs/blob/b4e83bebb5411630b2278fb9e4737f1999e693ae/test/unit-tests/function/relational/compareNatural.test.js#L126-L130). If the position of a Boolean depends only on type, both numeric types must lie on the same side of it. Otherwise, choosing a larger value from the type that comes first recreates the cycle.

The [control](mixed.ts) puts `false` and `true` first. It compares numbers and BigInts by value, breaking equal values by representation. Each decision now has a fixed priority. It uses the native relational operators so a large BigInt never needs to round to a floating-point number first. It treats signed zeroes as tied, rejects nonfinite values and uses exact numeric comparisons. Extending this policy to approximate equality, units, matrices or the rest of math.js would require further decisions.

**Try the diagram.** In the [viewer](../lab/README.md), select **math.js → Mixed types**. **Lexical control** leaves the cycle intact. **Group numbers** reverses just the first comparison. The order becomes `false`, `1`, `3n`. Change the first sign back to −1 to recover the cycle.

## Count the failures before running the test

Take two Booleans and the integers from −8 to 8 in both representations. The sample has 36 distinct values. A cycle needs a smaller number, a larger BigInt and one Boolean. Choose two different values from the 17 integers and one of the two Booleans. This predicts **272** cyclic triples among the 7,140 unordered triples.

The [enumeration](dispatch.ts) checks each triple and all 1,296 ordered pairs. Both dependency settings have the predicted 272 cycles. Grouping the numeric types changes only the Boolean–BigInt comparisons, 68 ordered pairs in total. The [order checker](audit.md) accepts all 36 values under the revised rule.

The [numeric tests](mixed.test.ts) check all 40,320 permutations of an eight-item sample, including tied zeroes. They also sample all 2,047 finite exponent fields in binary64, three fractions and both signs. Scaling by 2¹⁰⁷⁴ turns even the smallest subnormal into an integer. This gives an exact reference for the neighboring BigInts in both directions, or 73,692 comparisons. The sweep samples significands, so it does not cover every possible double.

## Reproduce

Use Node.js 24 or newer. From the portfolio root, run the complete example and its tests.

```sh
cd walkthroughs/natural-order
npm ci --ignore-scripts
npm test
```

To repeat only the dependency comparison, run `node dispatch.ts` and `node dispatch.ts --lexical` in the same directory. The assertions pin the library version and fail if the hook misses its target.
