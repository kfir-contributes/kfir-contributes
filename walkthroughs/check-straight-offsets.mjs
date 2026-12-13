// Compare the initial closed-line patch with the revision that handles shallow turns.
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [, , earlierPath, revisedPath] = process.argv;
if (!earlierPath || !revisedPath) {
  throw new Error("Usage: node check-straight-offsets.mjs <earlier module> <revised module>");
}
const { lineOffset: earlier } = await import(pathToFileURL(resolve(earlierPath)));
const { lineOffset: revised } = await import(pathToFileURL(resolve(revisedPath)));

function shift(offset, coordinates, d) {
  const line = { type: "LineString", coordinates };
  return offset(line, d, { units: "degrees" }).geometry.coordinates;
}

const distance = ([x, y], [u, v]) => Math.hypot(x - u, y - v);
const limit = 1e-9;
const worst = { split: 0, corners: 0, reverse: 0, open: 0, turn: 0 };
function check(key, actual, expected) {
  const error = distance(actual, expected);
  assert.ok(error <= limit, JSON.stringify({ key, actual, expected, error }));
  worst[key] = Math.max(worst[key], error);
}

// Construct a rectangle from a direction and its perpendicular. The first
// vertex is an extra point on the straight edge, at unequal distances from
// the corners in most cases. Both its normal and its expected shift are known.
function splitSide([x, y], u, v, r, s, size, d) {
  const at = (i, j) => [x + size * u * i - size * v * j, y + size * v * i + size * u * j];
  const point = [x, y];
  const corners = [at(s, 0), at(s, 3), at(-r, 3), at(-r, 0)];
  const ring = [point, ...corners, point];
  const length = Math.hypot(u, v);
  const target = [x + d * v / length, y - d * u / length];
  const old = shift(earlier, ring, d);
  const result = shift(revised, ring, d);
  assert.equal(result.length, 6);
  check("split", result[0], target);
  assert.deepEqual(result.at(-1), result[0]);
  assert.notEqual(result.at(-1), result[0]);

  // Splitting a side must preserve the four existing corners. Reversing a
  // path and the offset sign must keep the coordinates in reverse order.
  const plain = shift(revised, [...corners, corners[0]], d);
  const reversed = shift(revised, ring.toReversed(), -d);
  for (let i = 0; i < 4; i++) check("corners", result[i + 1], plain[i]);
  for (let i = 0; i < 6; i++) check("reverse", reversed[5 - i], result[i]);
  const open = [corners[3], point, corners[0]];
  check("open", shift(revised, open, d)[1], target);
  return distance(old[0], target) > limit;
}

const places = [[0, 0], [1, 1], [2, 0], [-10, 12], [-80, 32]];
let splits = 0, earlierMisses = 0;
for (const size of [1, 0.1, 0.003, 0.0001, 0.00001]) {
  let missed = 0;
  for (const point of places) {
    for (let u = 1; u <= 5; u++) for (let v = 0; v <= 6; v++) {
      for (let r = 1; r <= 5; r++) for (let s = 1; s <= 5; s++) {
        for (const d of [1, -1, 0.1, -0.1, 0.01, -0.01]) {
          if (splitSide(point, u, v, r, s, size, size * d)) missed++;
          splits++;
        }
      }
    }
  }
  console.log("Side scale", size, "earlier misses", missed, "of 26250");
  earlierMisses += missed;
}
assert.equal(splits, 131250);
assert.ok(earlierMisses > 0, "Pass the earlier closed-line implementation first");

// A nearly straight turn is still a turn. Use bearings of the input as
// actually represented and the half-angle formula as a separate reference.
let turns = 0;
function checkTurn(p, angle, size, turn, d) {
  const a = [p[0] - 3 * size * Math.cos(angle), p[1] - 3 * size * Math.sin(angle)];
  const b = [
    p[0] + 0.9 * size * Math.cos(angle + turn),
    p[1] + 0.9 * size * Math.sin(angle + turn),
  ];
  const incoming = Math.atan2(p[1] - a[1], p[0] - a[0]);
  const outgoing = Math.atan2(b[1] - p[1], b[0] - p[0]);
  const diff = outgoing - incoming;
  const half = Math.atan2(Math.sin(diff), Math.cos(diff)) / 2;
  const length = d / Math.cos(half);
  const heading = incoming + half;
  const target = [p[0] + length * Math.sin(heading), p[1] - length * Math.cos(heading)];
  check("turn", shift(revised, [a, p, b], d)[1], target);
  turns++;
}
const angles = [0, 1e-14, 1e-11, 1e-9, 1e-8, 1.6e-8, 1e-7, 1e-6, 1e-4, 0.003, 0.34, 1.569, 1.58, 2.41, 3.12];
for (const radians of angles) {
  for (const p of [[0, 0], [2, 1], [42.17, -16.72], [-118, 34]]) {
    for (const heading of [0, 0.14, 0.55, 1.56, 2, 2.7, 4, 5.78]) {
      for (const size of [1, 0.011, 0.0001]) for (const sign of [1, -1]) {
        for (const factor of [0, 0.001, 0.1, 1, -0.001, -0.1, -1]) {
          checkTurn(p, heading, size, sign * radians, factor * size);
        }
      }
    }
  }
}
assert.equal(turns, 20160);
console.log("Verified", splits, "split sides and", turns, "turns. Earlier split misses", earlierMisses);
console.log("Largest Euclidean errors in degrees", worst);
