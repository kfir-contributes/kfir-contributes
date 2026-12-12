import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [, , originalPath, patchedPath, flag] = process.argv;
if (!patchedPath || (flag && flag !== "--write")) {
  throw new Error("Usage: node offset.mjs <original module> <patched module> [--write]");
}

const load = async (path) => (await import(pathToFileURL(resolve(path)).href)).lineOffset;
const before = await load(originalPath);
const after = await load(patchedPath);
const rectangle = [[0, 0], [4, 0], [4, 3], [0, 3], [0, 0]];

function offset(algorithm, coordinates, distance = 1) {
  const line = { type: "LineString", coordinates };
  const snapshot = structuredClone(line);
  const result = algorithm(line, distance, { units: "degrees" });
  assert.deepEqual(line, snapshot);
  return result.geometry.coordinates;
}

const original = offset(before, rectangle);
const patched = offset(after, rectangle);
assert.deepEqual(original, [[0, -1], [5, -1], [5, 4], [-1, 4], [-1, 0]]);
assert.deepEqual(patched, [[-1, -1], [5, -1], [5, 4], [-1, 4], [-1, -1]]);
const open = rectangle.slice(0, -1);
assert.deepEqual(offset(before, open), offset(after, open));

function gap(points) {
  const [x, y] = points[0];
  const [u, v] = points.at(-1);
  return Math.hypot(x - u, y - v);
}

// Move the seam around a concave outline, then reverse the traversal.
const corners = [[0, 0], [1, 0], [1, 4], [-4, 4], [-4, -3], [0, -3]];
const inset = [[-1, 1], [0, 1], [0, 3], [-3, 3], [-3, -2], [-1, -2]];
const closeAt = (points, i) => points.slice(i).concat(points.slice(0, i + 1));
for (let i = 0; i < corners.length; i++) {
  const ring = closeAt(corners, i);
  const expected = closeAt(inset, i);
  assert.deepEqual(offset(after, ring, -1), expected);
  assert.deepEqual(offset(after, ring.toReversed(), 1), expected.toReversed());
}

function panel(shift, title, outline, color) {
  const project = ([x, y]) => [130 + 36 * x, 229 - 36 * y];
  const plot = (line) => line.map(project).join(" ");
  const ends = gap(outline) === 0 ? [outline[0]] : [outline[0], outline.at(-1)];
  const markers = ends.map(project).map(([x, y]) =>
    `<circle cx="${x}" cy="${y}" r="6" fill="${color}" stroke="#fff" stroke-width="2"/>`
  ).join("\n    ");
  const distance = gap(outline);
  const caption = distance ? `Endpoints ${distance.toFixed(3)}° apart` : "Endpoints meet";
  return `<g transform="translate(${shift} 0)">
    <text x="202" y="38" font-size="21" font-weight="bold">${title}</text>
    <rect x="58" y="49" width="288" height="252" fill="url(#grid)"/>
    <polyline points="${plot(rectangle)}" stroke="#697886" stroke-width="2" stroke-dasharray="6 5" fill="#e9eef3"/>
    <text x="202" y="180" fill="#465566" font-size="15">Input</text>
    <polyline points="${plot(outline)}" stroke="${color}" stroke-width="4" fill="none"/>
    ${markers}
    <text x="202" y="325" font-size="18" fill="${color}" font-weight="bold">${caption}</text>
  </g>`;
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="808" height="352" viewBox="0 0 808 352" font-family="Arial, sans-serif" fill="#18283c" text-anchor="middle">
  <title>Offset of a closed rectangle by one degree</title>
  <desc>The original output leaves a gap at the lower left. The revised output joins the two edges there.</desc>
  <defs>
    <pattern id="grid" x="58" y="49" width="36" height="36" patternUnits="userSpaceOnUse">
      <path d="M0 36V0H36" stroke="#d9e0e8" stroke-width="1.5" fill="none"/>
    </pattern>
  </defs>
  <rect width="808" height="352" rx="14" fill="#f8fafc"/>
  <path d="M404 28V323" stroke="#d3dce6"/>
  ${panel(0, "Original offset", original, "#b3441c")}
  ${panel(404, "Patched offset", patched, "#006b61")}
</svg>
`;

const file = new URL("./offset.svg", import.meta.url);
if (flag === "--write") writeFileSync(file, svg);
else assert.equal(readFileSync(file, "utf8").replaceAll("\r\n", "\n"), svg);
console.log(`Gap in degrees: ${gap(original)} -> ${gap(patched)}. Open line and 12 corner checks passed.`);
