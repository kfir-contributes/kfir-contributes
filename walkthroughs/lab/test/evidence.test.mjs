import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { readRoute, indexInRange } from "../src/route.ts";
import cases from "../src/cases.json" with { type: "json" };
import traces from "../data/albums.json" with { type: "json" };
import offsets from "../data/offsets.json" with { type: "json" };
import settings from "../data/settings.json" with { type: "json" };
import gaps from "../data/schemas.json" with { type: "json" };
import comparison from "../data/comparison.json" with { type: "json" };
import circles from "../data/radii.json" with { type: "json" };

test("a link can select only a known chapter and an in-range control", () => {
  const ids = cases.map((item) => item.id);
  assert.equal(new Set(ids).size, 8);
  assert.equal(readRoute("#beets?steps=ml", ids).params.get("steps"), "ml");
  const unknown = readRoute("#other?mask=51", ids);
  assert.equal(unknown.index, 0);
  assert.equal(unknown.params.size, 0);
  for (const invalid of [
    null,
    "",
    "-1",
    "3.2",
    "02",
    "1e1",
    "64",
    "Infinity",
    "NaN",
    "toString",
  ]) {
    assert.equal(indexInRange(invalid, 64, 28), 28);
  }
  assert.equal(indexInRange("0", 64, 28), 0);
  assert.equal(indexInRange("63", 64, 28), 63);
});

test("the document embeds its code and styles, with matching content hashes", () => {
  const html = readFileSync(new URL("../dist/index.html", import.meta.url), "utf8");
  for (const tag of ["script", "style"]) {
    const content = html.split("<" + tag + ">")[1].split("</" + tag + ">")[0];
    const digest = createHash("sha256").update(content).digest("base64");
    assert.ok(html.includes(tag + "-src 'sha256-" + digest + "'"));
  }
  assert.doesNotMatch(html, /<(?:script|img) [^>]*src=|<link [^>]*stylesheet/i);
  for (const entry of cases) {
    for (const key of ["source", "walk", "issue", "checks"]) {
      const url = new URL(entry[key]);
      assert.equal(url.origin, "https://github.com");
      assert.ok(html.includes(entry[key]));
    }
  }
});

test("all valid album operation prefixes agree with an independent membership model", () => {
  const visited = new Set();
  let same = 0,
    stale = 0,
    missing = 0;
  function visit(key, saved, visible, remaining, firstFailure) {
    const colors = {
      A: key.includes("x") ? "-" : "r",
      B: key.includes("e") ? "g" : "b",
      "-": "-",
    };
    const expected = colors[visible];
    const [db, id, actual, original, patch] = traces[key];
    assert.equal(db, saved, key);
    assert.equal(id, visible, key);
    assert.equal(actual, expected, key);
    assert.equal(patch, expected, key);
    // A later deletion can turn a stale read into an exception. The
    // reference experiment classifies a sequence by its first disagreement.
    const failure = firstFailure ?? (original === expected ? null : original);
    if (key) {
      if (!failure) same++;
      else if (failure === "!") missing++;
      else {
        assert.equal(failure, "r");
        stale++;
      }
    }
    visited.add(key);
    for (const action of new Set(remaining)) {
      const next = action === "m" ? "B" : action === "d" ? "-" : saved;
      visit(
        key + action,
        next,
        action === "l" ? saved : visible,
        remaining.replace(action, ""),
        failure,
      );
    }
  }
  visit("", "A", "A", "mdxell");
  assert.deepEqual(visited, new Set(Object.keys(traces)));
  assert.equal(visited.size, 1011);
  assert.deepEqual({ same, stale, missing }, { same: 62, stale: 344, missing: 604 });
});

test("the offset follows the same outline from every starting corner and direction", () => {
  const outlines = [
    [
      [-1, -1],
      [5, -1],
      [5, 4],
      [-1, 4],
    ],
    [
      [-1, 1],
      [0, 1],
      [0, 3],
      [-3, 3],
      [-3, -2],
      [-1, -2],
    ],
  ];
  for (const [shape, corners] of offsets.entries()) {
    const expected = outlines[shape],
      size = expected.length;
    assert.equal(corners.length, size);
    for (const [first, directions] of corners.entries()) {
      assert.equal(directions.length, 2);
      for (const [reverse, { before, after }] of directions.entries()) {
        assert.notDeepEqual(before[0], before.at(-1));
        const order = Array.from(
          { length: size + 1 },
          (_, n) => expected[(size + first + (reverse ? -n : n)) % size],
        );
        assert.deepEqual(after, order);
      }
    }
  }
});

test("the parser preserves a real statement boundary and rejects a dangling comma", () => {
  assert.equal(settings.length, 8);
  for (const { sql, postgres, results } of settings) {
    const patched = results[1];
    assert.deepEqual(patched.errors.length ? null : patched.statements, postgres, sql);
  }
  const counts = settings.map((row) =>
    row.results.map((r) => (r.errors.length ? "PRS" : r.statements.length)),
  );
  assert.deepEqual(counts, [
    [1, 1],
    ["PRS", 1],
    ["PRS", 1],
    [2, 1],
    [1, 1],
    ["PRS", "PRS"],
    [2, 2],
    ["PRS", 2],
  ]);
});

test("the 64 saved schema outcomes follow inheritance of both name rules", () => {
  assert.equal(gaps.length, 64);
  for (const [mask, actual] of gaps.entries()) {
    const expected = [];
    for (const [branch, kind] of ["cat", "fish"].entries()) {
      const effective = mask | (mask >> (2 * branch + 2));
      for (const [bit, field] of ["required", "properties"].entries()) {
        if (!(effective & (1 << bit)))
          expected.push(kind + ": missing from " + field + ": name");
      }
    }
    assert.deepEqual(actual, expected);
  }
  assert.equal(gaps.filter((list) => list.length > 0).length, 39);
});

test("the recorded strict cycle reverses on all three edges", () => {
  const { values, order, numeric } = comparison;
  for (const i of [0, 1, 2]) {
    const j = (i + 1) % 3;
    assert.equal(order[i][j], -1);
    assert.equal(order[j][i], 1);
    assert.equal(numeric[i][j], Math.sign(Number(values[i]) - Number(values[j])));
  }
});

test("each returned radius is within the requested precision of a known optimum", () => {
  assert.equal(circles.length, 12);
  for (const { shape, expected, precision, radius, before, after } of circles) {
    assert.ok(radius <= expected + 1e-12);
    assert.ok(expected - radius <= precision);
    if (shape === "rectangle") {
      assert.equal(after, 2);
      assert.ok(before > after);
    } else assert.equal(after, before);
  }
});
