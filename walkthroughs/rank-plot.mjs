import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import data from "./lab/data/rank-times.json" with { type: "json" };

const [flag] = process.argv.slice(2);
assert.ok([undefined, "--write", "--verify-log"].includes(flag));
const labels = ["Random", "Ties", "Sorted", "Missing"];
assert.deepEqual(data.series.map((item) => item.label), labels);
assert.deepEqual(data.columns, ["parent", "candidate", "pandas rank"]);
assert.deepEqual(data.widths, [32, 128, 256, 512, 1024, 4096]);
assert.equal(data.values, 32768);
assert.equal(data.unit, "ms");
const lines = flag === "--verify-log" ? readFileSync(0, "utf8").split(/\r?\n/) : [];
for (const { label, rows } of data.series) {
  assert.equal(rows.length, data.widths.length);
  for (const [i, times] of rows.entries()) {
    assert.equal(times.length, 3);
    assert.ok(times.every((t) => Number.isFinite(t) && t > 0));
    if (flag !== "--verify-log") continue;
    const prefix = [label.toLowerCase(), data.values, data.widths[i], ""].join(" ");
    const matches = lines.filter((line) => line.includes(prefix));
    assert.equal(matches.length, 1, prefix);
    const timings = matches[0].split(prefix)[1].trim().split(/\s+/).slice(0, 3);
    assert.deepEqual(timings.map(Number), times, prefix);
  }
}
if (flag === "--verify-log") console.log("Matched all 72 median times to the Linux job.");

const scan = "#994121";
const patch = "#007264";
const ink = "#142c43";
const column = data.widths.indexOf(4096);
const limit = Math.max(...data.series.map((d) => Math.max(...d.rows[column].slice(0, 2))));
const scaled = (ms) => (365 * ms / limit).toFixed(2);
const rows = data.series.map(({ label, rows }, i) => {
  const [before, after] = rows[column];
  return `<g transform="translate(0 ${109 + 53 * i})">
    <text x="25" y="6" font-weight="600">${label}</text>
    <rect x="142" y="-12" width="${scaled(before)}" height="10" rx="2" fill="${scan}"/>
    <rect x="142" y="2" width="${scaled(after)}" height="10" rx="2" fill="${patch}"/>
    <g text-anchor="end">
      <text x="636" y="6" fill="${scan}">${before.toFixed(3)}</text>
      <text x="752" y="6" fill="${patch}">${after.toFixed(3)}</text>
      <text x="874" y="6" font-weight="bold">${(before / after).toFixed(1)}×</text>
    </g>
  </g>`;
});
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 325" width="900" height="325" role="img" aria-labelledby="title desc" font-family="system-ui, sans-serif" font-size="18" fill="${ink}">
  <title id="title">Bottleneck rolling ranks for a 4,096-value window</title>
  <desc id="desc">Median runtime on 32,768 elements in one Linux job. Upper and lower bars show the original scan and the patch on a shared linear scale. ${data.series.map(({ label, rows }) => label + " went from " + rows[column][0] + " to " + rows[column][1] + " milliseconds.").join(" ")}</desc>
  <rect width="900" height="325" fill="#f6f9fc" rx="14"/>
  <text x="25" y="36" font-size="23" font-weight="bold">Rolling rank · 32,768 values</text>
  <text x="874" y="35" text-anchor="end">Window 4,096 · lower times are better</text>
  <g font-size="16" font-weight="600" fill="#405a71">
    <text x="25" y="73">Input</text>
    <text x="142" y="73">Median of six runs</text>
    <g text-anchor="end">
      <text x="636" y="73" fill="${scan}">Scan (ms)</text>
      <text x="752" y="73" fill="${patch}">Patch (ms)</text>
      <text x="874" y="73">Speedup</text>
    </g>
  </g>
  <path d="M25 84H874 M25 136H874 M25 189H874 M25 242H874" fill="none" stroke="#cddce6"/>
  ${rows.join("\n  ")}
  <text x="25" y="309" font-size="15.5" fill="#405a71">Same arrays and Linux runner · Python 3.12 · NumPy 2.5.3 · minimum 2,048 valid values</text>
</svg>
`;

const output = new URL("./rank-times.svg", import.meta.url);
if (flag === "--write") writeFileSync(output, svg);
else assert.equal(readFileSync(output, "utf8").replaceAll("\r\n", "\n"), svg);
console.log("Verified four input families and six widths per family.");
