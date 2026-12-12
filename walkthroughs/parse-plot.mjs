import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import rows from "./lab/data/parse-counts.json" with { type: "json" };

const [flag] = process.argv.slice(2);
assert.ok(flag === undefined || flag === "--write");
const { input, before, after } = rows.at(-1);
assert.equal(input, "abcdefgh");
assert.deepEqual(before.slice(0, 2), [2 ** input.length, 2 ** input.length]);
assert.deepEqual(after.slice(0, 2), [1, 2 ** input.length]);

const blue = "#1b51ba";
const rust = "#a33d19";
const green = "#00664e";
const grid = "#9fb6cb";

function slot(ch, index) {
  const x = 215 + index * 56;
  // Show one of the 256 routes by choosing a different rule at each fork.
  const y = index % 3 === 1 ? 18 : -18;
  const path = (dy) => `M-28 0 C-16 0 -15 ${dy} 0 ${dy} S16 0 28 0`;
  return `<g transform="translate(${x} 0)" text-anchor="middle">
    <text y="66" font-family="Consolas, monospace" font-size="19" font-weight="700">${ch}</text>
    <g transform="translate(0 131)">
      <path d="M-28 0H28" stroke="${blue}" stroke-width="3"/>
      <path d="M-3 -3C-39 -54 39 -54 3 -3" fill="none" stroke="${rust}" stroke-width="2.4" stroke-dasharray="4 3"/>
      <circle r="5.5" fill="${blue}"/>
    </g>
    <g transform="translate(0 207)">
      <path d="${path(-y)}" fill="none" stroke="${grid}" stroke-width="2"/>
      <path d="${path(y)}" fill="none" stroke="${blue}" stroke-width="3"/>
      <circle cy="${-y}" r="5" fill="white" stroke="${grid}" stroke-width="2"/>
      <circle cy="${y}" r="6" fill="${blue}"/>
    </g>
  </g>`;
}

function result(row, y, title, note) {
  return `<g transform="translate(0 ${y})">
    <text x="24" y="-1" font-weight="700" font-size="19">${title}</text>
    <text x="24" y="22" fill="#476179" font-size="15.5">${note}</text>
    <g text-anchor="middle" font-size="30" font-weight="700">
      <text x="718" y="12" fill="${before[row] === after[row] ? green : rust}">${before[row]}</text>
      <path d="M760 1h32m-7 -7 7 7-7 7" stroke="#718ba2" stroke-width="2" fill="none"/>
      <text x="836" y="12" fill="${green}">${after[row]}</text>
    </g>
  </g>`;
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 912 300"
  role="img" aria-labelledby="title desc" font-family="Segoe UI, Arial, sans-serif" fill="#142f48">
  <title id="title">How many paths lead to the same tree?</title>
  <desc id="desc">Two grammars parse abcdefgh. Removing empty steps changes 256 results to one in the first grammar. The second has two real choices per letter and retains all 256 results.</desc>
  <rect width="912" height="300" rx="16" fill="#f5f9fc"/>
  <text x="24" y="31" font-size="22" font-weight="700">How many paths lead to the same tree?</text>
  <g fill="#385675" font-size="16" font-weight="600">
    <text x="24" y="66">Grammar</text>
    <text x="718" y="66" text-anchor="middle">Original</text>
    <text x="836" y="66" text-anchor="middle">Patch</text>
  </g>
  <path d="M24 79h864M24 162h864M24 250h864" stroke="#c4d5e3" fill="none"/>
  ${[...input].map(slot).join("\n  ")}
  ${result(0, 115, "Empty steps", "One valid route")}
  ${result(1, 201, "Two rules", "Two choices each")}
  <path d="M24 274h25" stroke="${rust}" stroke-width="2.5" stroke-dasharray="5 3"/>
  <text x="59" y="279" fill="#385675" font-size="16">Empty step</text>
  <path d="M202 274h25" stroke="${blue}" stroke-width="3"/>
  <text x="237" y="279" fill="#385675" font-size="16">A valid path</text>
  <path d="M389 274h25" stroke="${grid}" stroke-width="2"/>
  <text x="424" y="279" fill="#385675" font-size="16">Another valid choice</text>
</svg>
`;

const out = new URL("./parse-trees.svg", import.meta.url);
if (flag === "--write") writeFileSync(out, svg);
else assert.equal(readFileSync(out, "utf8").replaceAll("\r\n", "\n"), svg);
console.log("The diagram matches both measured grammars.");
