import assert from "node:assert/strict";
import { compareNatural, version } from "mathjs";
import { findStrictCycle } from "./cycle.ts";

const inputs = ["0.5", ...Array.from({ length: 15 }, (_, i) => `1e${i - 7}`)];
const cycle = findStrictCycle(inputs, (a, b) => compareNatural(a, b));
assert.ok(cycle, "The pinned version should reproduce math.js #3855");
const [a, b, c] = cycle;

console.log(`math.js ${version}, cycle found among ${inputs.length} strings`);
for (const [left, right] of [[a, b], [b, c], [c, a]]) {
  const forward = compareNatural(left, right);
  const reverse = compareNatural(right, left);
  console.log(`"${left}" < "${right}"   forward ${forward}   reverse ${reverse}`);
  assert.ok(forward < 0 && reverse > 0);
}

// A numeric comparison is a useful control for these finite numeric strings.
assert.equal(findStrictCycle(inputs, (x, y) => Number(x) - Number(y)), undefined);
