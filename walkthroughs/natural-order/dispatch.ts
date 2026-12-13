import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { auditOrder } from "./audit.ts";
import { compareScalar, compareWithNames, type Scalar } from "./mixed.ts";

// Each run starts in a fresh Node process. For the control, change only
// the text comparison imported by compareNatural. Leave installed files alone.
const lexical = process.argv.includes("--lexical");
let replacements = 0;
const hook = lexical
  ? registerHooks({
      resolve(id, context, next) {
        if (
          id === "javascript-natural-sort" &&
          context.parentURL?.endsWith(
            "/mathjs/lib/esm/function/relational/compareNatural.js",
          )
        ) {
          replacements++;
          const code = "export default (a, b) => a < b ? -1 : a > b ? 1 : 0";
          return {
            url: "data:text/javascript," + encodeURIComponent(code),
            shortCircuit: true,
          };
        }
        return next(id, context);
      },
    })
  : undefined;
const math = await import("mathjs");
hook?.deregister();
assert.equal(math.version, "15.3.0");
assert.equal(replacements, lexical ? 1 : 0);
const compare = math.compareNatural;
assert.equal(compare("10", "2"), lexical ? -1 : 1);

function checkCycle(values: unknown[]) {
  const signs = values.map((x) => values.map((y) => compare(x, y)));
  assert.deepEqual(signs, [
    [0, -1, 1],
    [1, 0, -1],
    [-1, 1, 0],
  ]);
  const result = auditOrder(values, compare);
  assert.ok(!result.ok && result.kind === "transitivity");
}

const strings = ["0.5", "1e-7", "1e-6"];
if (lexical) assert.ok(auditOrder(strings, compare).ok);
else checkCycle(strings);
checkCycle([3n, false, 1]);
checkCycle([math.bignumber(23), math.unit("100cm"), 22]);

// Exhaust all pairs and unordered triples in a small exact-integer domain.
// Check the shape of the disagreements as well as the total counts.
const sample: Scalar[] = [false, true];
for (let n = -8; n <= 8; n++) sample.push(BigInt(n), n);
const old = sample.map((a) => sample.map((b) => compare(a, b)));
let changes = 0;
let cycles = 0;
for (const [i, a] of sample.entries()) {
  for (const [j, b] of sample.entries()) {
    assert.equal(old[i][j] + old[j][i], 0);
    assert.equal(old[i][j], compareWithNames(a, b));
    const flip =
      (typeof a === "boolean" && typeof b === "bigint") ||
      (typeof a === "bigint" && typeof b === "boolean");
    assert.equal(old[i][j] !== compareScalar(a, b), flip);
    if (flip) changes++;
  }
  for (let j = i + 1; j < sample.length; j++) {
    for (let k = j + 1; k < sample.length; k++) {
      const sign = old[i][j];
      const cycle = sign !== 0 && sign === old[j][k] && sign === old[k][i];
      // Input order is Boolean, then (bigint, number) for each value.
      // The only cycles have a number smaller than the bigint.
      const expected =
        typeof a === "boolean" &&
        typeof sample[j] === "number" &&
        typeof sample[k] === "bigint";
      assert.equal(cycle, expected);
      if (cycle) cycles++;
    }
  }
}
assert.equal(changes, 68);
assert.equal(cycles, 272);
assert.ok(auditOrder(sample, compareScalar).ok);
console.log(lexical ? "Lexical control" : "Original dependency", {
  cycles,
  changes,
});
