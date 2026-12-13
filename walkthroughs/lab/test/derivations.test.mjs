import assert from "node:assert/strict";
import test from "node:test";
import {
  forms,
  lengths,
  trace,
  routeCount,
  tokenTree,
  groupings,
  sampleWord,
} from "../src/derivations.ts";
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

test("all 96 saved token trees reflect their rule and declaration order", () => {
  const kept = ["", "a", "b", "ab"];
  let different = 0;
  for (let left = 0; left < 4; left++) {
    for (let right = 0; right < 4; right++) {
      for (const first of [0, 1]) {
        const reading = tokenTree(left, right, first);
        const desired = [kept[left], kept[right]];
        const shared = desired[first];
        assert.deepEqual(reading.expected, desired);
        assert.deepEqual(reading.original, desired);
        assert.deepEqual(reading.patch, desired);
        assert.deepEqual(reading.previous, [shared, shared]);
        if (reading.previous.some((value, i) => value !== desired[i])) different++;
      }
    }
  }
  assert.equal(different, 24);
  for (const invalid of [-1, 4, NaN, 0.5]) {
    assert.throws(() => tokenTree(invalid, 0, 1), RangeError);
    assert.throws(() => tokenTree(1, invalid, 0), RangeError);
    assert.throws(() => tokenTree(2, 3, invalid), RangeError);
  }
});

// Enumerate all nonempty prefixes and recurse on the rest. A group is
// legal exactly when its letters match a*b*c*, even if some are absent.
function partitions(word) {
  if (!word) return [[]];
  const result = [];
  for (let i = 1; i <= word.length; i++) {
    const first = word.slice(0, i);
    if (!/^a*b*c*$/.test(first)) continue;
    for (const rest of partitions(word.slice(i))) result.push([first, ...rest]);
  }
  return result;
}

test("every selectable grouping is legal and each legal grouping appears exactly once", () => {
  let words = [""];
  let excess = 0,
    missing = 0,
    equal = 0,
    trees = 0;
  for (let n = 1; n <= 5; n++) {
    words = words.flatMap((prefix) => ["a", "b", "c"].map((c) => prefix + c));
    for (const word of words) {
      assert.equal(sampleWord(word), word);
      const { earlier, patch, ways, required, optional, split } = groupings(word);
      const expected = partitions(word);
      const actual = Array.from({ length: ways }, (_, i) => split(i));
      assert.deepEqual(actual.sort(), expected.sort(), word);
      assert.equal(required + optional, n - 1);
      assert.equal(required, split(0).length - 1);
      assert.deepEqual(split(ways - 1), [...word]);
      assert.equal(patch, expected.length);
      if (earlier > patch) excess++;
      else if (earlier < patch) missing++;
      else equal++;
      trees += patch;
    }
  }
  assert.deepEqual(
    { excess, missing, equal, trees },
    { excess: 145, missing: 102, equal: 116, trees: 2161 },
  );
});

test("groups accept only recorded words and valid path indices", () => {
  for (const invalid of [
    null,
    "",
    "aabcae",
    "aaaaaa",
    "ab\n",
    "AB",
    "__proto__",
    "toString",
    "<b>",
  ]) {
    assert.equal(sampleWord(invalid), "ab");
    assert.throws(() => groupings(invalid), RangeError);
  }
  assert.deepEqual(groupings("ab").split(0), ["ab"]);
  assert.deepEqual(groupings("ab").split(1), ["a", "b"]);
  assert.deepEqual(groupings("ba").split(0), ["b", "a"]);
  for (const path of [1, -1, 0.5, NaN, Infinity]) {
    assert.throws(() => groupings("ba").split(path), RangeError);
  }
});
