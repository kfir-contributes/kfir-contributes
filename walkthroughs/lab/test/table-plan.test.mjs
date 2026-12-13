import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { tablePlan } from "../src/table-plan.ts";

test("64 direct terminals give two extreme grouping policies", () => {
  const halves = tablePlan(64, 6);
  assert.deepEqual(halves.depths, Array(64).fill(6));
  assert.equal(halves.entries, 6110);
  assert.equal(halves.masks, 574);

  const suffix = tablePlan(64, 63);
  assert.deepEqual(
    suffix.depths,
    Array.from({ length: 64 }, (_, i) => Math.min(63, i + 1)),
  );
  assert.equal(suffix.entries, 4286);
  assert.equal(suffix.masks, 2269);

  const capped = tablePlan(64, 8);
  assert.deepEqual([capped.depths[0], capped.depths.at(-1)], [1, 8]);
  assert.equal(capped.entries, 5977);
  assert.equal(capped.masks, 675);
});

test("every cap agrees with the Python optimizer based on counting right turns", () => {
  const digest = createHash("sha256");
  let plans = 0;
  let positions = 0;
  for (let n = 2; n <= 64; ++n) {
    let smallest = Infinity;
    for (let h = Math.ceil(Math.log2(n)); h < n; ++h) {
      const { entries, masks, depths } = tablePlan(n, h);
      assert.equal(depths.length, n);
      assert.ok(Math.max(...depths) <= h);
      assert.ok(entries <= smallest);
      smallest = entries;
      assert.equal(masks, depths.reduce((a, b) => a + b, 0) + 3 * n - 2);
      // Each leaf accounts for 1/2^depth of a complete binary tree.
      assert.equal(
        depths.reduce((sum, d) => sum + (1n << BigInt(h - d)), 0n),
        1n << BigInt(h),
      );
      digest.update([n, h, entries, masks, ...depths].join(",") + "\n");
      plans++;
      positions += n;
    }
    assert.equal(smallest, n * n + 3 * n - 2);
  }
  assert.deepEqual([plans, positions], [1758, 77673]);
  // Regenerate with the fingerprint function in field-shapes/test_shapes.py.
  assert.equal(
    digest.digest("hex"),
    "0efafed63437df36e47cb504840f245c8e0bd368cbe8e128053e85fe998c0251",
  );
});

test("invalid plan sizes are rejected and the cache never exposes a mutable array", () => {
  for (const n of [1, 0, -1, 65, 2.2, NaN, Infinity, "9"]) {
    assert.throws(() => tablePlan(n, 6), RangeError);
  }
  for (const h of [0, -1, 5, 64, 6.5, NaN, Infinity, "7"]) {
    assert.throws(() => tablePlan(64, h), RangeError);
  }
  const output = tablePlan(12, 4);
  output.depths[0] = 200;
  assert.equal(tablePlan(12, 4).depths[0], 2);
});
