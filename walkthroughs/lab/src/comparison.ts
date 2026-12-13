import { compareScalar, compareWithNames } from "../../natural-order/mixed.ts";
import { auditOrder } from "../../natural-order/audit.ts";
import sample from "../data/comparison.json";
import { bar, choice, element, onPill, pills, select, setCaption, stage } from "./controls.ts";
import { good, bad, ink, svg } from "./plot.ts";
import { initial, saveOptions } from "./route.ts";

const pairs = [
  [0, 1],
  [1, 2],
  [2, 0],
] as const;
const mixed = [3n, false, 1] as const;
const samples = [sample.values, ["3n", "false", "1"]];
const signs = (table: number[][]) => pairs.map(([i, j]) => table[i][j]);
const methods = [
  ["Natural sort", "Numeric control", "Illustrative ties"],
  ["Natural sort", "Lexical control", "Group numbers"],
];
// The two examples have the same observed signs. The control in dispatch.ts
// still finds this cycle for mixed inputs when type names sort lexically.
const observed = signs(sample.order);
const presets = [
  [observed, signs(sample.numeric), [0, 0, -1]],
  [
    observed,
    pairs.map(([a, b]) => compareWithNames(mixed[a], mixed[b])),
    pairs.map(([a, b]) => compareScalar(mixed[a], mixed[b])),
  ],
];
const display = (sign: number) => (sign < 0 ? "−1" : sign > 0 ? "+1" : "0");

function drawGraph(labels: string[], results: number[], valid: boolean, description: string) {
  const pos = [
    [160, 35],
    [255, 194],
    [65, 194],
  ];
  const color = valid ? good : bad;
  const lines = pairs.map(([i, j], k) => {
    const [from, to] = results[k] > 0 ? [j, i] : [i, j];
    const [x, y] = pos[from],
      [u, v] = pos[to];
    const margin = (v === y ? 52 : 31) / Math.hypot(u - x, v - y);
    const dx = (u - x) * margin,
      dy = (v - y) * margin;
    const style =
      results[k] === 0
        ? 'stroke="#597082" stroke-dasharray="5 4"'
        : `stroke="${color}" marker-end="url(#tip)"`;
    return `<line x1="${x + dx}" y1="${y + dy}" x2="${u - dx}" y2="${v - dy}" stroke-width="2.8" ${style}/>`;
  });
  const nodes = pos.map(
    ([x, y], i) => `
    <rect x="${x - 44}" y="${y - 21}" width="88" height="42" rx="9" fill="#e7eff9"/>
    <text font-size="19" font-family="Consolas,monospace" fill="${ink}" text-anchor="middle" x="${x}" y="${y + 6}">${labels[i]}</text>`,
  );
  const tip = `<defs><marker id="tip" markerWidth="9" markerHeight="9" refX="7" refY="4.5" orient="auto"><path d="M0 0L8 4.5L0 9Z" fill="${color}"/></marker></defs>`;
  return svg("0 0 320 230", description, tip + lines.join("") + nodes.join(""));
}

function report(labels: string[], results: number[]) {
  const table = labels.map(() => labels.map(() => 0));
  for (const [k, [i, j]] of pairs.entries()) {
    table[i][j] = results[k];
    table[j][i] = -results[k];
  }
  const result = auditOrder([0, 1, 2], (a, b) => table[a][b]);
  if (result.ok) {
    const description = result.groups
      .map((group) => group.map((i) => labels[i]).join(" = "))
      .join(" < ");
    return { valid: true, title: "Consistent on these inputs", description };
  }
  if (result.kind !== "transitivity") throw new Error("The matrix must reverse every sign.");
  const [a, b, c] = result.indices;
  const relation = (i: number, j: number) => (table[i][j] === 0 ? " = " : " < ");
  const chain = labels[a] + relation(a, b) + labels[b] + relation(b, c) + labels[c];
  return {
    valid: false,
    title: results.includes(0) ? "Inconsistent ties" : "Strict cycle",
    description: chain + ", yet " + labels[a] + " > " + labels[c] + ".",
  };
}

export function math(params: URLSearchParams) {
  const group = initial(params, "mixed", samples.length);
  const method = initial(params, "method", methods[group].length);
  // Three base-three digits encode the 27 possible choices of forward signs.
  const code = initial(params, "code", 27, -1);
  bar.innerHTML =
    choice("compare-data", "Inputs", ["Strings", "Mixed types"], group) +
    '<div id="compare-options"></div>';
  const input = select("compare-data");
  input.onchange = () => {
    const group = Number(input.value);
    showComparisons(group, 0, -1);
    saveOptions(group ? { mixed: 1, method: 0 } : { method: 0 });
  };
  showComparisons(group, method, code);
}

function showComparisons(group: number, method: number, code: number) {
  const labels = samples[group];
  const results =
    code < 0
      ? [...presets[group][method]]
      : pairs.map((_, k) => (Math.floor(code / 3 ** k) % 3) - 1);
  element("compare-options").innerHTML = pills(
    "method",
    "Comparison method",
    methods[group],
    method,
  );
  const rows = pairs.map(
    ([i, j], k) => `<tr>
    <td class="code">${labels[i]}, ${labels[j]}</td>
    <td><select aria-label="Compare ${labels[i]} with ${labels[j]}" id="sign-${k}">
      ${[-1, 0, 1].map((value) => `<option value="${value}">${display(value)}</option>`).join("")}
    </select></td>
    <td id="reverse-${k}"></td></tr>`,
  );
  stage.innerHTML = `<div class="cycle">
    <div id="arrows"></div>
    <table><caption id="kind"></caption>
    <thead><tr><th>Pair</th><th>Sign</th><th>Reverse</th></tr></thead>
    <tbody>${rows.join("")}</tbody></table></div>
    <p id="compare-note" ${group ? "" : "hidden"}></p>`;

  function render(preset: number) {
    const verdict = report(labels, results);
    element("arrows").innerHTML = drawGraph(
      labels,
      results,
      verdict.valid,
      verdict.description,
    );
    setCaption(verdict.title, verdict.description);
    const captions = group
      ? ["math.js 15.3.0", "Lexical type names", "Grouped control"]
      : ["math.js 15.3.0", "Numeric order", "Synthetic ties"];
    element("kind").textContent = captions[preset] ?? "Edited signs";
    if (group)
      element("compare-note").textContent =
        [
          "3n is a BigInt. The first two pairs compare type names. The last compares the values 1 and 3.",
          "Ordinary text order still puts boolean between bigint and number. All three arrows stay put.",
          "Only the first arrow flips. Putting Booleans before both numeric types keeps the two numbers in value order.",
        ][preset] ?? "You changed the signs. Choose a method to restore its comparisons.";
    for (const [i, control] of Array.from(element("method").children).entries()) {
      control.setAttribute("aria-pressed", String(i === preset));
    }
    for (const [k, value] of results.entries()) {
      element<HTMLSelectElement>("sign-" + k).value = String(value);
      element("reverse-" + k).textContent = display(-value);
      element("reverse-" + k)
        .closest("tr")
        ?.toggleAttribute("data-changed", group === 1 && preset === 2 && value !== observed[k]);
    }
  }

  for (const k of pairs.keys()) {
    const input = element<HTMLSelectElement>("sign-" + k);
    input.onchange = () => {
      results[k] = Number(input.value);
      const encoded = results.reduce((n, v, i) => n + (v + 1) * 3 ** i, 0);
      saveOptions(group ? { mixed: 1, code: encoded } : { code: encoded });
      render(-1);
    };
  }
  onPill("method", (i) => {
    results.splice(0, 3, ...presets[group][i]);
    saveOptions(group ? { mixed: 1, method: i } : { method: i });
    render(i);
  });
  render(code < 0 ? method : -1);
}
