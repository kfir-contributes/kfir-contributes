import test from "node:test";
import assert from "node:assert/strict";
import { blockRanks, gapBlocks, lastRankable, scanRank, wideRank } from "../src/rank.ts";
import sparse from "../data/rank-sparse.json" with { type: "json" };
import precision from "../data/rank-precision.json" with { type: "json" };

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

// Enumerate presence masks, including the replayed prefix and short final
// blocks. Count each active window directly, independently of the span rule.
test("the last rankable endpoint agrees with a scan of every small window", () => {
  let checked = 0;
  let earlier = 0;
  let overlapOnly = 0;
  for (let width = 1; width <= 7; width++) {
    for (let length = width; length <= 2 * width; length++) {
      for (let mask = 0; mask < 1 << length; mask++) {
        const indices = [];
        const valid = [];
        for (let end = 0; end < length; end++) {
          if (!(mask & (1 << end))) continue;
          indices.push(end);
          let present = 0;
          for (let i = Math.max(0, end + 1 - width); i <= end; i++) {
            present += (mask >> i) & 1;
          }
          valid.push(present);
        }
        for (let min = 1; min <= width; min++) {
          const i = valid.findLastIndex((n) => n >= min);
          const last = indices[i];
          for (const skip of new Set([min - 1, width - 1])) {
            const result = lastRankable(indices, width, min, skip);
            assert.equal(result, last >= skip ? last : null);
            if (result === null && i >= 0) overlapOnly++;
            if (result !== null && result !== indices.at(-1)) earlier++;
            checked++;
          }
        }
      }
    }
  }
  assert.equal(checked, 536034);
  assert.equal(earlier, 33948);
  assert.equal(overlapOnly, 6134);
});

test("an isolated last value must not hide the first result of the new block", () => {
  // These are zero-based positions relative to the second block.
  assert.equal(lastRankable([0, 511, 1023], 512, 2, 511), 511);
  assert.equal(lastRankable([511, 1023], 512, 2, 511), null);
  assert.equal(lastRankable([0, 510, 1023], 512, 2, 511), null);
  assert.throws(() => lastRankable([0], 4, 0, 0), RangeError);
});

test("compressed zero runs give the same rank as sorting the entire window", () => {
  for (const width of [4, 5, 17, 512]) {
    for (const gap of [false, true]) {
      for (let code = 0; code < 3 ** 4; code++) {
        const tail = Array.from({ length: 4 }, (_, i) => (Math.floor(code / 3 ** i) % 3) - 1);
        const values = [...Array(width - 1).fill(0), ...tail];
        if (gap) values[0] = null;
        for (let i = 0; i < tail.length; i++) {
          const actual = wideRank(width, gap, tail, i);
          const window = values.slice(i, i + width);
          const sorted = window.filter((x) => x !== null).sort((a, b) => a - b);
          const first = sorted.indexOf(tail[i]);
          const last = sorted.lastIndexOf(tail[i]);
          const score =
            sorted.length < width ? null : Math.fround((first + last) / (width - 1) - 1);
          assert.deepEqual(actual, {
            value: tail[i],
            missing: width - sorted.length,
            below: first,
            tied: last - first,
            above: sorted.length - 1 - last,
            score,
          });
        }
      }
    }
  }
  assert.equal(wideRank(1, true, [3], 0).score, 0);
  for (const index of [-1, 0.5, 4]) {
    assert.throws(() => wideRank(4, true, [0, 1, -1, 0], index), RangeError);
  }
});

test("single-precision rounding reproduces the two earlier algorithms on native inputs", () => {
  const f = Math.fround;
  let changedAfterAppend = 0;
  let checked = 0;
  for (const { window, leadingGap, start, scan, blocks, fixed } of precision.rows) {
    for (const i of start.keys()) {
      const counts = wideRank(window, leadingGap, start, i);
      const { below, tied, missing, score } = counts;
      // A float32 accumulator stops changing at 2^24 increments.
      const max = 2 ** 24;
      const n = Math.min(max, window - missing);
      const g = 2 * Math.min(max, below);
      const e = Math.min(max, tied + 1);
      const normalize = (rank, count) => f(2 * (f(rank / count) - 0.5));
      const short = n < f(window) ? null : normalize(f(0.5 * (f(g + e) - 1)), n - 1);
      const long = missing ? null : normalize(f(below + tied / 2), window - 1);
      assert.equal(short, scan[i]);
      assert.equal(long, blocks[i]);
      assert.equal(score, fixed[i]);
      if (short !== long) changedAfterAppend++;
      checked++;
    }
  }
  assert.equal(checked, 12);
  assert.equal(changedAfterAppend, 7);
});

test("period counts agree with inspecting each window, including overlaps and short tails", () => {
  let cases = 0;
  for (let width = 1; width <= 10; width++) {
    for (let length = width; length <= 5 * width + 1; length++) {
      for (let spacing = 0; spacing <= 2 * width + 1; spacing++) {
        const row = Array.from({ length }, (_, i) => !spacing || i % spacing !== 0);
        const expected = [];
        let first = width - 1;
        while (first < length) {
          const start = first + 1 - width;
          const chunk = row.slice(start, start + 2 * width);
          let count = 0;
          for (let i = width; i <= chunk.length; i++)
            if (chunk.slice(i - width, i).every(Boolean)) count++;
          expected.push({ count, full: chunk.every(Boolean) });
          first += chunk.length - width + 1;
        }
        for (const limit of [0, 1, 2, width]) {
          const want = expected.map(({ count, full }) => ({
            count,
            method: count === 0 ? "skip" : full || count > limit ? "sort" : "scan",
          }));
          assert.deepEqual(gapBlocks(length, width, spacing, limit), want);
          cases++;
        }
      }
    }
  }
  assert.equal(cases, 15120);
  for (const args of [
    [2, 3, 0, 1],
    [4, 0, 0, 0],
    [4, 3, -1, 1],
    [4, 2, 1, 1.5],
  ]) {
    assert.throws(() => gapBlocks(...args), RangeError);
  }
});

test("the full-window formula reproduces every count from the native spacing sweep", () => {
  const { length, width, limit, rows } = sparse;
  assert.deepEqual([length, width, limit], [32768, 4096, 32]);
  assert.deepEqual(
    rows.map((row) => row.spacing),
    [4096, 4097, 4104, 4127, 4128, 4129, 4160, 4224, 4225, 8192, 0, 1],
  );
  for (const { spacing, outputs } of rows) {
    const blocks = gapBlocks(length, width, spacing, limit);
    assert.equal(blocks.length, 7);
    assert.equal(
      blocks.reduce((sum, { count }) => sum + count, 0),
      outputs,
      String(spacing),
    );
    if (spacing === 8192) {
      assert.deepEqual(
        blocks.map(({ count }) => count),
        [4096, 1, 4095, 3, 4093, 5, 4091],
      );
    }
    if (spacing >= width && spacing <= 4225) {
      const expected = spacing - width;
      const method = !expected ? "skip" : expected <= limit ? "scan" : "sort";
      for (const block of blocks) assert.deepEqual(block, { count: expected, method });
    }
  }
});
