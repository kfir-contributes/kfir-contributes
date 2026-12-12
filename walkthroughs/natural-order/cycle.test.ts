import assert from "node:assert/strict";
import test from "node:test";
import { findStrictCycle } from "./cycle.ts";

test("orders each distinct position in both directions only once", () => {
  const input = Object.freeze(["d", "a", "c", "b"]);
  const calls = new Set<string>();
  const cycle = findStrictCycle(input, (a, b) => {
    assert.notEqual(a, b);
    assert.ok(!calls.has(a + b));
    calls.add(a + b);
    return a.charCodeAt(0) - b.charCodeAt(0);
  });
  assert.equal(cycle, undefined);
  assert.equal(calls.size, input.length * (input.length - 1));
});

test("returns the original objects, even with non-unit comparison signs", () => {
  const samples = [{ id: 0 }, { id: 1 }, { id: 2 }];
  const cycle = findStrictCycle(samples, (a, b) => {
    if (a.id === b.id) return 0;
    return (a.id + 1) % 3 === b.id ? -7 : 2;
  });
  assert.ok(cycle);
  for (const vertex of cycle) assert.ok(samples.includes(vertex));
  assert.equal(new Set(cycle).size, 3);
});

test("an invalid comparison cannot complete the cycle", () => {
  for (const invalid of [NaN, 0, -1]) {
    const compare = (a: number, b: number) => {
      if (a === 0 && b === 2) return invalid;
      if (a === b) return 0;
      return (a + 1) % 3 === b ? -1 : 1;
    };
    assert.equal(findStrictCycle([0, 1, 2], compare), undefined);
  }
});

test("agrees with direct enumeration on all 4,096 four-item tables", () => {
  const inputs = [0, 1, 2, 3];
  // Six unordered pairs, each either increasing, decreasing, tied, or broken.
  const states = [[-1, 1], [1, -1], [0, 0], [-1, -1]];
  for (let code = 0; code < 4 ** 6; code++) {
    const table = inputs.map(() => inputs.map(() => 0));
    let remaining = code;
    for (const i of inputs) {
      for (const j of inputs) {
        if (i >= j) continue;
        [table[i][j], table[j][i]] = states[remaining % 4];
        remaining = Math.floor(remaining / 4);
      }
    }

    const valid = (a: number, b: number, c: number) =>
      table[a][b] === -1 && table[b][c] === -1 && table[c][a] === -1 &&
      table[b][a] === 1 && table[c][b] === 1 && table[a][c] === 1;
    const expected = inputs.some(a =>
      inputs.some(b => inputs.some(c => valid(a, b, c))),
    );
    const found = findStrictCycle(inputs, (a, b) => table[a][b]);
    assert.equal(found !== undefined, expected, `table ${code}`);
    if (found) assert.ok(valid(...found), `invalid cycle in table ${code}`);
  }
});
