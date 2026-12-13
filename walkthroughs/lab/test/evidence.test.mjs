import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { readRoute, indexInRange } from "../src/route.ts";
import cases from "../src/cases.json" with { type: "json" };
import fieldLesson from "../src/field-case.json" with { type: "json" };
import wms from "../data/wms.json" with { type: "json" };
import traces from "../data/albums.json" with { type: "json" };
import handoff from "../data/midi-handoff.json" with { type: "json" };
import offsets from "../data/offsets.json" with { type: "json" };
import steps from "../data/open-offsets.json" with { type: "json" };
import splits from "../data/split-offsets.json" with { type: "json" };
import { copyStart, splitDisplacement, worstOffset } from "../src/offset.ts";
import settings from "../data/settings.json" with { type: "json" };
import gaps from "../data/schemas.json" with { type: "json" };
import comparison from "../data/comparison.json" with { type: "json" };
import flights from "../data/flights.json" with { type: "json" };
import circles from "../data/radii.json" with { type: "json" };

test("a link can select only a known chapter and an in-range control", () => {
  const ids = cases.map((item) => item.id);
  assert.equal(new Set(ids).size, 11);
  assert.equal(ids.length, 11);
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
  for (const entry of [...cases, fieldLesson]) {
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

test("copying a point closes all 20 examples at the wrong offset", () => {
  const rows = offsets.flat(2);
  assert.equal(rows.length, 20);
  for (const { input, before, after, d } of rows) {
    const original = structuredClone(before);
    const shortcut = copyStart(before);
    assert.deepEqual(shortcut[0], shortcut.at(-1));
    assert.equal(worstOffset(input, shortcut, d).error, 1);
    assert.equal(worstOffset(input, after, d).error, 0);
    assert.deepEqual(before, original);
  }
});

test("a split can move along a straight side while all normal distances still match", () => {
  // On the tilted rectangle the displacement along (1,5) has length
  // six steps in one direction and four in reverse. On the triangle it is 3/4 of a diagonal.
  const expected = [
    [6 * Math.sqrt(26), 4 * Math.sqrt(26)],
    [0.75 * Math.SQRT2, 0],
  ];
  for (const [shape, records] of splits.entries()) {
    for (const [reverse, { input, d, previous, revised }] of records.entries()) {
      for (const points of [previous, revised]) {
        assert.deepEqual(points[0], points.at(-1));
        assert.ok(worstOffset(input, points, d).error < 1e-12);
      }
      const { drift, target } = splitDisplacement(input, previous[0], d);
      assert.ok(Math.abs(drift - expected[shape][reverse]) < 1e-12);
      assert.ok(splitDisplacement(input, revised[0], d).drift < 1e-12);
      assert.ok(Math.hypot(target[0] - revised[0][0], target[1] - revised[0][1]) < 1e-12);
      const opposite = records[1 - reverse].revised.toReversed();
      revised.forEach(([x, y], i) => {
        assert.ok(Math.hypot(x - opposite[i][0], y - opposite[i][1]) < 1e-12);
      });
    }
  }
});

test("the open step exposes the direction lost at a collapsed join", () => {
  const [forward, reverse] = steps;
  assert.deepEqual(reverse.input, forward.input.toReversed());
  assert.equal(reverse.d, -forward.d);
  assert.deepEqual(reverse.after, forward.after.toReversed());
  assert.deepEqual(worstOffset(forward.input, forward.before, forward.d), {
    error: 1,
    vertex: 2,
  });
  assert.equal(worstOffset(reverse.input, reverse.before, reverse.d).error, 0);
  for (const row of steps) {
    assert.equal(worstOffset(row.input, row.after, row.d).error, 0);
    assert.deepEqual(row.before[0], row.after[0]);
    assert.deepEqual(row.before.at(-1), row.after.at(-1));
  }
});

test("offsets are signed perpendicular distances, even on a diagonal edge", () => {
  const input = [
    [0, 0],
    [3, 4],
  ];
  const right = [
    [4, -3],
    [7, 1],
  ];
  assert.equal(worstOffset(input, right, 5).error, 0);
  assert.equal(worstOffset(input, right, -5).error, 10);
  assert.throws(() => worstOffset(input, [], 1), /Missing/);
  assert.throws(() => worstOffset([input[0], input[0]], right, 2), /nonzero/);
  assert.throws(
    () =>
      worstOffset(
        input,
        [
          [0, NaN],
          [0, 1],
        ],
        1,
      ),
    /Invalid/,
  );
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

test("camera drift is half the sidebar width at zoom four", () => {
  const { control, stopped, target } = flights;
  assert.deepEqual(target, { lng: 7, lat: 47, zoom: 4 });
  assert.deepEqual(
    control.map((p) => p.width),
    [-160, -80, -40, 0, 40, 80, 160],
  );
  const world = 512 * 2 ** target.zoom;
  for (const row of control) {
    const visibleCenter = (Math.max(row.width, 0) + 512 + Math.min(row.width, 0)) / 2;
    assert.equal(row.x, 256);
    assert.equal(((row.lng - target.lng) / 360) * world, visibleCenter - row.x);
  }
  assert.deepEqual(
    stopped.map((frame) => frame.ms),
    Array.from({ length: 10 }, (_, i) => i * 10),
  );
  for (const [i, frame] of stopped.entries()) {
    assert.ok(frame.lng < target.lng && frame.lat < target.lat && frame.zoom < target.zoom);
    if (i) assert.ok(frame.zoom > stopped[i - 1].zoom);
  }
  assert.deepEqual(stopped[5], { ms: 50, lng: 6.94733198, lat: 46.72539328, zoom: 3.18562734 });
});

test("the WMS merge changes only the custom northing-first request in 1.3", () => {
  const east = "10,15,25,35";
  const north = "15,10,35,25";
  assert.deepEqual(
    wms.map((r) => r.code),
    ["TEST:NE", "TEST:EN", "EPSG:4326"],
  );
  for (const row of wms) {
    assert.deepEqual(row.original, [east, row.code === "EPSG:4326" ? north : east]);
    assert.deepEqual(row.merged, [east, row.code === "TEST:EN" ? east : north]);
  }
});

test("the last queued note precedes the marker or stays out of the stream", () => {
  for (const stage of ["decode", "enqueue"]) {
    for (const driver of ["before", "join", "return"]) {
      const previous = handoff.before[stage][driver];
      const current = handoff.after[stage][driver];
      const pending = driver === "return";
      assert.deepEqual(previous.read, pending ? [60, 61] : [60, 61, 94]);
      assert.deepEqual(previous.polls, [null, pending ? 94 : null, null, null]);
      assert.equal(previous.waits, 0);
      // Discarding every last note would also hide the race. A writer already
      // inside put() must finish, even if the driver itself does not wait.
      const writing = stage === "enqueue";
      assert.deepEqual(current.read, pending && !writing ? [60, 61] : [60, 61, 94]);
      assert.deepEqual(current.polls, [null, null, null, null]);
      assert.equal(current.waits, Number(pending && writing));
    }
  }
});
