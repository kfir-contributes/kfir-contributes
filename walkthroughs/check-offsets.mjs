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
