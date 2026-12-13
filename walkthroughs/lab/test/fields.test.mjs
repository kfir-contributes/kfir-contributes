import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import reference from "../data/optional-fields.json" with { type: "json" };
import { optionalFields, widths } from "../src/fields.ts";

test("the switch at nine fields changes the rule count while preserving all inputs", () => {
  assert.deepEqual(
    widths,
    reference.map((row) => String(row.width)),
  );
  for (const row of reference) {
    const plan = optionalFields(row.width);
    assert.equal(plan.before, row.before);
    assert.equal(plan.after, row.after);

    // Build nonempty suffixes independently. Each new letter can stand
    // alone, precede a suffix or be absent. Only the start can be empty.
    let suffixes = [];
    for (const head of [...plan.alphabet].reverse()) {
      suffixes = [head, ...suffixes.map((tail) => head + tail), ...suffixes];
    }
    const words = new Set(["", ...suffixes]);
    assert.equal(words.size, suffixes.length + 1);
    assert.equal(words.size, plan.inputs);
    for (let mask = 0; mask < plan.inputs; ++mask) assert.ok(words.delete(plan.word(mask)));
    assert.equal(words.size, 0);
  }
});

test("field names and half-open spans match LALR and Earley for all 8,190 selections", () => {
  let words = 0;
  let spans = 0;
  for (const { width, sha256 } of reference) {
    const plan = optionalFields(width);
    const hash = createHash("sha256");
    for (let mask = 0; mask < plan.inputs; ++mask) {
      const word = plan.word(mask);
      const positions = plan.read(word);
      assert.equal(positions.length, width);
      // Match the Python checker's tuple order, punctuation and final LF.
      const tuples = positions.flatMap((p, i) => {
        if (p === null) return [];
        assert.equal(plan.alphabet[i], word.slice(p.start, p.end));
        return [`('${p.name}', ${p.start}, ${p.end})`];
      });
      assert.equal(tuples.length, word.length);
      hash.update(`[${tuples.join(", ")}]\n`);
      ++words;
      spans += tuples.length;
    }
    assert.equal(hash.digest("hex"), sha256, `width ${width}`);
  }
  assert.deepEqual([words, spans], [8190, 45057]);
});

test("every duplicate and out-of-order pair is rejected, including the last field", () => {
  let count = 0;
  for (const { width } of reference) {
    const { alphabet, read } = optionalFields(width);
    for (const [i, first] of [...alphabet].entries()) {
      for (const second of alphabet.slice(0, i + 1)) {
        assert.equal(read(first + second), null);
        ++count;
      }
    }
    assert.equal(read(alphabet + "X"), null);
    assert.equal(read("a"), null);
  }
  assert.equal(count, 364);
});

test("widths and masks are bounded before interpreting a selection", () => {
  for (const bad of [0, -1, 1.5, 13, Infinity, NaN, "9"]) {
    assert.throws(() => optionalFields(bad), RangeError);
  }
  for (const width of [1, 8, 9, 12]) {
    const plan = optionalFields(width);
    for (const bad of [-1, 1.5, plan.inputs, Infinity, NaN, "1"]) {
      assert.throws(() => plan.word(bad), RangeError);
    }
    assert.equal(plan.word(0), "");
    assert.equal(plan.word(plan.inputs - 1), plan.alphabet);
    assert.equal(plan.word(1 << (width - 1)), plan.alphabet.at(-1));
  }
});
