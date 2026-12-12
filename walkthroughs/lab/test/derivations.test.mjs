import assert from "node:assert/strict";
import test from "node:test";
import { forms, lengths, trace, routeCount } from "../src/derivations.ts";
import counts from "../data/parse-counts.json" with { type: "json" };

test("a path can select only a recorded case and a legal route", () => {
  for (const n of [-1, 0.5, NaN, Infinity]) {
    assert.throws(() => trace(n, 0, 0), RangeError);
    assert.throws(() => trace(0, n, 0), RangeError);
    assert.throws(() => trace(0, 0, n), RangeError);
  }
  assert.throws(() => trace(0, 0, 1), RangeError);
  assert.throws(() => trace(lengths.length, 0, 0), RangeError);
  assert.throws(() => trace(0, forms.length, 0), RangeError);
  assert.throws(() => trace(7, 2, 256), RangeError);
});

test("all valid routes preserve the letters, including when paths look identical", () => {
  let routes = 0;
  let choices = [""];
  for (const [size, item] of counts.entries()) {
    // Enumerate independently by appending the two possible rule names.
    choices = choices.flatMap((route) => [route + "L", route + "R"]);
    assert.equal(item.input, "abcdefgh".slice(0, size + 1));
    assert.deepEqual(item.before, [choices.length, choices.length, 2 * choices.length]);
    for (let form = 0; form < forms.length; form++) {
      const total = routeCount(size, form);
      assert.equal(total, form === 0 ? 1 : choices.length);
      assert.equal(item.after[form], total);
      for (let path = 0; path < total; path++) {
        const result = trace(size, form, path);
        routes++;
        assert.equal(result.before, item.before[form]);
        assert.equal(result.after, total);
        assert.equal(result.steps.map((step) => step.letter).join(""), item.input);
        const labels = result.steps.map((step) => (step.right ? "R" : "L")).join("");
        assert.equal(labels, choices[path]);
        for (const [i, step] of result.steps.entries()) {
          if (form === 0) {
            assert.equal(step.alternate, null);
            continue;
          }
          const next = trace(size, form, step.alternate);
          assert.equal(next.steps[i].alternate, path);
          const changed = next.steps.map((s, j) => s.right !== result.steps[j].right);
          assert.equal(changed.filter(Boolean).length, 1);
          assert.ok(changed[i]);
        }
      }
    }
  }
  assert.equal(routes, 1028);
});
