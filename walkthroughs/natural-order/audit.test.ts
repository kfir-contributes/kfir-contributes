import assert from "node:assert/strict";
import test from "node:test";
import { compareNatural } from "mathjs";
import { auditOrder } from "./audit.ts";
import { findStrictCycle } from "./cycle.ts";

test("orders positions stably, including duplicates, without re-reading any pair", () => {
  const input = Object.freeze(
    [3, 1, 3, 5, 1, 0].map((key, id) => ({ key, id })),
  );
  const calls = new Set<number>();
  const result = auditOrder(input, (a, b) => {
    const pair = a.id * input.length + b.id;
    assert.ok(!calls.has(pair));
    calls.add(pair);
    return (a.key - b.key) * 17;
  });
  assert.deepEqual(result, { ok: true, groups: [[5], [1, 4], [0, 2], [3]] });
  assert.equal(calls.size, input.length ** 2);
  assert.deepEqual(
    auditOrder([], () => assert.fail()),
    { ok: true, groups: [] },
  );
});

test("distinguishes invalid results, nonzero diagonals and broken reverse signs", () => {
  for (const indices of [
    [0, 0],
    [0, 1],
    [1, 0],
  ]) {
    const result = auditOrder([0, 1], (a, b) =>
      a === indices[0] && b === indices[1] ? NaN : a - b,
    );
    assert.deepEqual(result, { ok: false, kind: "invalid-result", indices });
  }
  assert.deepEqual(
    auditOrder([1], () => 7),
    {
      ok: false,
      kind: "reflexivity",
      indices: [0],
    },
  );
  assert.deepEqual(auditOrder([".a", "0xa"], compareNatural), {
    ok: false,
    kind: "sign-reversal",
    indices: [0, 1],
  });
  const failure = new Error("comparison failed");
  assert.throws(
    () =>
      auditOrder([1], () => {
        throw failure;
      }),
    failure,
  );
});

test("a pairwise sign-correct cycle breaks transitivity", () => {
  const words = ["0.5", "1e-7", "1e-6"];
  const result = auditOrder(words, compareNatural);
  assert.ok(!result.ok && result.kind === "transitivity");
  const [a, b, c] = result.indices.map((i) => words[i]);
  assert.ok(
    compareNatural(a, b) < 0 &&
      compareNatural(b, c) < 0 &&
      compareNatural(c, a) < 0,
  );
});

test("uses the sign of a numeric result, including negative zero and infinities", () => {
  const result = auditOrder([4, 4, 2], (a, b) => {
    if (a === b) return -0;
    return a < b ? -Infinity : Infinity;
  });
  assert.deepEqual(result, { ok: true, groups: [[2], [0, 1]] });
});

test("an inconsistent tie can escape a strict triangle search", () => {
  const close = (a: number, b: number) => (Math.abs(a - b) <= 1 ? 0 : a - b);
  assert.equal(findStrictCycle([0, 1, 2], close), undefined);
  for (const order of [
    [0, 1, 2],
    [0, 2, 1],
    [2, 1, 0],
  ]) {
    const result = auditOrder(order, close);
    assert.ok(!result.ok && result.kind === "transitivity");
    assert.deepEqual(
      result.indices.map((i) => order[i]),
      [2, 1, 0],
    );
  }
});

// Deliberately cubic reference. It uses only the definition, with no sorting
// or insertion logic in common with the implementation.
function consistent(table: number[][]) {
  for (const [a, row] of table.entries()) {
    if (row[a] !== 0) return false;
    for (const [b, ab] of row.entries()) {
      if (ab !== -table[b][a]) return false;
      if (ab > 0) continue;
      for (const [c, bc] of table[b].entries()) {
        if (bc <= 0 && row[c] > 0) return false;
      }
    }
  }
  return true;
}

function checkTable(table: number[][]) {
  const positions = table.map((_, i) => i);
  const result = auditOrder(positions, (a, b) => table[a][b]);
  assert.equal(result.ok, consistent(table));
  if (result.ok) {
    const ranks = new Map<number, number>();
    for (const [rank, group] of result.groups.entries()) {
      assert.ok(group.length > 0);
      for (const item of group) {
        assert.ok(!ranks.has(item));
        ranks.set(item, rank);
      }
    }
    assert.equal(ranks.size, positions.length);
    for (const a of positions)
      for (const b of positions) {
        assert.equal(Math.sign(ranks.get(a)! - ranks.get(b)!), table[a][b]);
      }
    return true;
  }
  // Verify every returned counterexample independently.
  switch (result.kind) {
    case "reflexivity": {
      const [a] = result.indices;
      assert.notEqual(table[a][a], 0);
      break;
    }
    case "sign-reversal": {
      const [a, b] = result.indices;
      assert.ok(table[a][b] !== -table[b][a]);
      break;
    }
    case "transitivity": {
      const [a, b, c] = result.indices;
      assert.ok(table[a][b] <= 0 && table[b][c] <= 0 && table[a][c] > 0);
      break;
    }
    default:
      assert.fail("A table of signs cannot produce NaN.");
  }
  return false;
}

test("all 19,683 possible three-position sign tables", () => {
  let valid = 0;
  for (let code = 0; code < 3 ** 9; code++) {
    const table = Array.from({ length: 3 }, (_, a) =>
      Array.from(
        { length: 3 },
        (_, b) => (Math.floor(code / 3 ** (3 * a + b)) % 3) - 1,
      ),
    );
    if (checkTable(table)) valid++;
  }
  assert.equal(valid, 13);
});

test("all 59,049 five-position tables with zero diagonals and reversing signs", () => {
  let valid = 0;
  for (let code = 0; code < 3 ** 10; code++) {
    let remaining = code;
    const table = Array.from({ length: 5 }, () => Array(5).fill(0) as number[]);
    for (let a = 0; a < 5; a++) {
      for (let b = a + 1; b < 5; b++) {
        const sign = (remaining % 3) - 1;
        table[a][b] = sign;
        table[b][a] = sign === 0 ? 0 : -sign;
        remaining = Math.floor(remaining / 3);
      }
    }
    if (checkTable(table)) valid++;
  }
  assert.equal(valid, 541);
});
