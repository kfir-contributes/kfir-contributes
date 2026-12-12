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

// Closing the coordinate list alone leaves the last edge slanted.
const copied = [...original.slice(0, -1), original[0]];
assert.equal(gap(copied), 0);
const miss = Math.abs(copied.at(-1)[0] - patched.at(-1)[0]);
assert.equal(miss, 1);

function panel(shift, title, outline, color, caption) {
  const project = ([x, y]) => [86 + 32 * x, 197 - 32 * y];
  const plot = (line) => line.map(project).join(" ");
  const marker = (point, fill, r = 6) => {
    const [cx, cy] = project(point);
    return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" stroke="#fff" stroke-width="2"/>`;
  };
  const start = outline[0];
  const target = patched[0];
  const guide = outline === copied ? `
    <polyline points="${plot([patched.at(-2), target, start])}" stroke="#2054a4" stroke-dasharray="4 3" stroke-width="2" fill="none"/>
    ${marker(target, "#2054a4", 5)}` : "";
  return `<g transform="translate(${shift} 0)">
    <text x="150" y="35" font-size="21" font-weight="bold">${title}</text>
    <rect x="22" y="53" width="256" height="192" fill="url(#grid)"/>
    <polyline points="${plot(rectangle)}" stroke="#64798d" stroke-width="2" stroke-dasharray="6 5" fill="#e9eef3"/>
    <text x="150" y="154" fill="#465566" font-size="16">Input</text>${guide}
    <polyline points="${plot(outline)}" stroke="${color}" stroke-width="4" fill="none"/>
    ${marker(start, color)}${gap(outline) ? "\n    " + marker(outline.at(-1), color) : ""}
    <text x="150" y="273" font-size="18" fill="${color}" font-weight="bold">${caption}</text>
  </g>`;
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="298" viewBox="0 0 900 298" font-family="Arial, sans-serif" fill="#18283c" text-anchor="middle">
  <title>Offset of a closed rectangle by one degree</title>
  <desc>The original output leaves a gap. Copying the first point to the end closes it at the wrong corner. Intersecting the two shifted edges gives the correct rectangle.</desc>
  <defs>
    <pattern id="grid" x="22" y="53" width="32" height="32" patternUnits="userSpaceOnUse">
      <path d="M0 32V0H32" fill="none" stroke="#d5e2ec" stroke-width="1.5"/>
    </pattern>
  </defs>
  <rect width="900" height="298" rx="14" fill="#f8fafc"/>
  <path d="M300 21V277 M600 21V277" stroke="#d3dce6"/>
  ${panel(0, "Original", original, "#b3441c", `Gap of ${gap(original).toFixed(3)}°`)}
  ${panel(300, "Copy first point", copied, "#9a5012", `Closed, but ${miss}° off`)}
  ${panel(600, "Join shifted edges", patched, "#006b61", "Correct corner")}
</svg>
`;

const file = new URL("./offset.svg", import.meta.url);
if (flag === "--write") writeFileSync(file, svg);
else assert.equal(readFileSync(file, "utf8").replaceAll("\r\n", "\n"), svg);
console.log(`Gap in degrees: ${gap(original)} -> ${gap(patched)}. Open line and 12 corner checks passed.`);
