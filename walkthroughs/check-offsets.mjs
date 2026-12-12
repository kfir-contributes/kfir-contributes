import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [, , beforePath, afterPath] = process.argv;
if (!beforePath || !afterPath) {
  throw new Error("Usage: node check-offsets.mjs <original module> <revised module>");
}
const load = async (path) => (await import(pathToFileURL(resolve(path)))).lineOffset;
const before = await load(beforePath);
const after = await load(afterPath);

// Four distinct points in the 3 by 3 grid. Exclude straight and reversing
// turns, where two supporting lines do not specify a unique intersection.
const grid = Array.from({ length: 9 }, (_, i) => [i % 3, Math.floor(i / 3)]);
function turn(a, b, c) {
  return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
}

function* paths(closed) {
  for (const a of grid) {
    for (const b of grid) {
      for (const c of grid) {
        if (!turn(a, b, c)) continue;
        for (const d of grid) {
          if (a === d || !turn(b, c, d)) continue;
          if (closed && (!turn(c, d, a) || !turn(d, a, b))) continue;
          yield closed ? [a, b, c, d, a] : [a, b, c, d];
        }
      }
    }
  }
}

// Do not intersect shifted segments. At each end of each original edge,
// project the displacement onto its right normal. An open endpoint must
// also have no displacement along the edge.
function residual(input, output, distance, closed) {
  if (input.length !== output.length) return Infinity;
  let worst = 0;
  const last = input.length - 1;
  for (let i = 0; i < last; i++) {
    const dx = input[i + 1][0] - input[i][0];
    const dy = input[i + 1][1] - input[i][1];
    const length = Math.hypot(dx, dy);
    for (let j = i; j <= i + 1; j++) {
      const x = output[j][0] - input[j][0];
      const y = output[j][1] - input[j][1];
      const perpendicular = (x * dy - y * dx) / length;
      worst = Math.max(worst, Math.abs(perpendicular - distance));
      if (!closed && (j === 0 || j === last)) {
        worst = Math.max(worst, Math.abs((x * dx + y * dy) / length));
      }
    }
  }
  if (closed) {
    const gap = Math.hypot(output[0][0] - output[last][0], output[0][1] - output[last][1]);
    worst = Math.max(worst, gap);
  }
  return worst;
}

const tolerance = 1e-10;
for (const closed of [false, true]) {
  const row = { cases: 0, original: 0, revised: 0, worst: 0 };
  if (closed) row.copied = 0;
  for (const coordinates of paths(closed)) {
    const line = { type: "LineString", coordinates };
    const snapshot = structuredClone(line);
    for (const distance of [-1, 1]) {
      const options = { units: "degrees" };
      const a = before(line, distance, options).geometry.coordinates;
      const b = after(line, distance, options).geometry.coordinates;
      row.cases++;
      if (residual(coordinates, a, distance, closed) <= tolerance) row.original++;
      if (closed) {
        // A tempting shortcut closes the output at the wrong corner.
        const copied = [...a.slice(0, -1), a[0]];
        if (residual(coordinates, copied, distance, true) <= tolerance) row.copied++;
      }
      const error = residual(coordinates, b, distance, closed);
      assert.ok(error <= tolerance, JSON.stringify({ coordinates, distance, output: b, error }));
      row.revised++;
      row.worst = Math.max(row.worst, error);
      assert.deepEqual(line, snapshot);
    }
  }
  assert.equal(row.cases, closed ? 3744 : 4896);
  assert.equal(row.original, closed ? 0 : 4656);
  if (closed) assert.equal(row.copied, 0);
  console.log(closed ? "Closed" : "Open", row);
}

// Use a second construction for oblique edges. For unit right normals u, v,
// a displacement parallel to u + v projects to the same length on both.
// Scaling that vector by distance / (1 + dot(u, v)) gives both projections exactly
// in real arithmetic. A reversal has no unique join and is outside this test.
function shifted(point, u, v, distance) {
  const scale = distance / (1 + (u[0] * v[0] + u[1] * v[1]));
  return point.map((x, i) => x + scale * (u[i] + v[i]));
}

function rightNormal([x, y], [a, b]) {
  const length = Math.hypot(a - x, b - y);
  return [(b - y) / length, (x - a) / length];
}

function deviation(actual, expected) {
  assert.equal(actual.length, expected.length);
  let worst = 0;
  for (let i = 0; i < actual.length; i++) {
    const [x, y] = actual[i];
    worst = Math.max(worst, Math.hypot(x - expected[i][0], y - expected[i][1]));
  }
  return worst;
}

function offset(fn, coordinates, distance) {
  const line = { type: "LineString", coordinates };
  return fn(line, distance, { units: "degrees" }).geometry.coordinates;
}

const close = (points) => [...points, [...points[0]]];
const rotate = (points, i) => points.slice(i).concat(points.slice(0, i));
const bound = 1e-9;
let seed = 1735;
function random() {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
  return seed / 2 ** 32;
}

const peaks = {};
let newStarts = 0;
const samples = 4096;
for (let trial = 0; trial < samples; trial++) {
  const initialSeed = seed;
  const n = 3 + Math.floor(11 * random());
  const phase = 2 * Math.PI * random();
  const points = Array.from({ length: n }, (_, i) => {
    const angle = phase + (2 * Math.PI * (i + 0.5 * random())) / n;
    const radius = 2 + 12 * random();
    return Object.freeze([radius * Math.cos(angle), radius * Math.sin(angle)]);
  });
  const normals = points.map((p, i) => rightNormal(p, points[(i + 1) % n]));
  const distance = (trial % 2 === 0 ? 1 : -1) * (0.01 + 0.65 * random());
  const expected = points.map((p, i) =>
    shifted(p, normals[(i + n - 1) % n], normals[i], distance),
  );
  const ring = close(points);
  const result = offset(after, ring, distance);
  function check(label, actual, target) {
    const error = deviation(actual, target);
    assert.ok(error <= bound, JSON.stringify({ trial, initialSeed, label, error }));
    peaks[label] = Math.max(peaks[label] ?? 0, error);
  }

  assert.ok(deviation(offset(before, ring, distance), close(expected)) > bound);
  check("closed", result, close(expected));
  assert.deepEqual(result[0], result.at(-1));
  assert.notEqual(result[0], result.at(-1));

  // Open endpoints only move normal to their one adjacent segment.
  const open = expected.slice();
  open[0] = shifted(points[0], normals[0], normals[0], distance);
  open[n - 1] = shifted(points[n - 1], normals[n - 2], normals[n - 2], distance);
  check("originalOpen", offset(before, points, distance), open);
  check("open", offset(after, points, distance), open);

  check("reversed", offset(after, ring.toReversed(), -distance), result.toReversed());
  const angle = 2 * Math.PI * random();
  const c = Math.cos(angle),
    s = Math.sin(angle),
    scale = 0.5 + random();
  const transform = ([x, y]) => [scale * (x * c - y * s) + 11, scale * (x * s + y * c) - 21];
  check(
    "transformed",
    offset(after, ring.map(transform), scale * distance),
    result.map(transform),
  );

  for (let start = 1; start < n; start++) {
    const moved = offset(after, close(rotate(points, start)), distance);
    check("seam", moved, close(rotate(result.slice(0, -1), start)));
    newStarts++;
  }
}
assert.equal(newStarts, 28594);
console.log("Oblique outlines", samples, "other starting positions", newStarts, peaks);
