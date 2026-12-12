import test from "node:test";
import assert from "node:assert/strict";
import { blockRanks, scanRank } from "../src/rank.ts";

test("every six-value sequence agrees with the direct scan at every step", () => {
  const symbols = [null, -2, 0, 5];
  let checked = 0;
  for (let code = 0; code < symbols.length ** 6; code++) {
    const values = Array.from({ length: 6 }, (_, i) => symbols[(code >> (2 * i)) & 3]);
    for (let width = 1; width <= values.length; width++) {
      for (let minimum = 1; minimum <= width; minimum++) {
        const result = blockRanks(values, width, minimum);
        assert.equal(result.length, values.length);
        for (let i = 0; i < result.length; i++) {
          const { score, prior, below, tied, above } = result[i];
          const expected = scanRank(values, i, width, minimum);
          if (expected === null) assert.equal(score, null);
          else assert.ok(score !== null && Math.abs(score - expected) < 1e-14);
          if (values[i] !== null) assert.equal(below + tied + above, prior);
          checked++;
        }
      }
    }
  }
  assert.equal(checked, 516096);
});

test("a fresh block starts with the previous history and uses the same tie policy", () => {
  const result = blockRanks([4, 1, 3, 4, null, 2, 2, 6, 1, 2], 4, 1);
  assert.equal(result[7].blockStart, 0);
  assert.deepEqual(result[8], {
    score: -1,
    prior: 3,
    below: 0,
    tied: 0,
    above: 3,
    blockStart: 5,
  });
  assert.deepEqual(result[9], {
    score: 0,
    prior: 3,
    below: 1,
    tied: 1,
    above: 1,
    blockStart: 5,
  });
  assert.equal(result[4].score, null);
  assert.equal(result[0].score, 0);
  assert.equal(result[6].score, -0.5);
  assert.deepEqual(blockRanks([], 1, 1), []);
  for (const pair of [
    [0, 1],
    [2, 0],
    [2, 3],
    [0.1, 1],
    [2, 1.5],
  ]) {
    assert.throws(() => blockRanks([1, 2], ...pair), RangeError);
  }
});
