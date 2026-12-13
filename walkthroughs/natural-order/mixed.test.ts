import assert from "node:assert/strict";
import test from "node:test";
import { auditOrder } from "./audit.ts";
import { compareScalar, type Scalar } from "./mixed.ts";

test("a Boolean cannot separate two numeric representations", () => {
  const values: Scalar[] = [3n, false, 1];
  assert.deepEqual(auditOrder(values, compareScalar), {
    ok: true,
    groups: [[1], [2], [0]],
  });
  assert.equal(compareScalar(false, 2), -1);
  assert.equal(compareScalar(0, false), 1);
  assert.equal(compareScalar(2n, 2), -1);
  assert.equal(compareScalar(2n, 3), -1);
});

test("all input permutations keep numeric value first and representation second", () => {
  // The two zeroes tie. A stable sort preserves the relative input order.
  const input: Scalar[] = [true, 0, 1n, -0, false, 0n, 1, -1n];
  const group = [1, 4, 5, 4, 0, 3, 6, 2];
  let tested = 0;
  function permute(prefix: number[], rest: number[]) {
    if (rest.length === 0) {
      const expected = prefix.toSorted((i, j) => group[i] - group[j]);
      const result = prefix.toSorted((i, j) =>
        compareScalar(input[i], input[j]),
      );
      assert.deepEqual(result, expected);
      tested++;
      return;
    }
    for (const next of rest) {
      permute(
        [...prefix, next],
        rest.filter((i) => i !== next),
      );
    }
  }
  permute(
    [],
    input.map((_, i) => i),
  );
  assert.equal(tested, 40320);
});

test("cross-type comparisons agree with exact integers at every finite exponent", () => {
  // Scale both arguments by 2^1074 so that even a subnormal is an integer.
  // Construct the double from bits and compute its scaled value separately.
  const bits = new DataView(new ArrayBuffer(8));
  const leading = 1n << 52n;
  let tested = 0;
  for (let exponent = 0n; exponent < 2047n; exponent++) {
    for (const fraction of [0n, 1n, leading - 1n]) {
      const magnitude =
        exponent === 0n ? fraction : (leading + fraction) << (exponent - 1n);
      for (const sign of [0n, 1n]) {
        bits.setBigUint64(0, (sign << 63n) | (exponent << 52n) | fraction);
        const value = bits.getFloat64(0);
        const scaled = sign ? -magnitude : magnitude;
        const floor = scaled >> 1074n;
        for (const integer of [floor - 1n, floor, floor + 1n]) {
          // A number follows a bigint of the same value.
          const expected = scaled < integer << 1074n ? -1 : 1;
          assert.equal(compareScalar(value, integer), expected);
          assert.equal(compareScalar(integer, value), -expected);
          tested += 2;
        }
      }
    }
  }
  assert.equal(tested, 73692);
});

test("reject nonfinite numbers regardless of the other type", () => {
  for (const value of [NaN, Infinity, -Infinity]) {
    for (const other of [false, 0n, 0, value]) {
      assert.throws(() => compareScalar(value, other), RangeError);
      assert.throws(() => compareScalar(other, value), RangeError);
    }
  }
});
