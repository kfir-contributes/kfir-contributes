import { auditOrder } from "../../natural-order/audit.ts";
import sample from "../data/comparison.json";
import { bar, element, onPill, pills, setCaption, stage } from "./controls.ts";
import { good, bad, ink, svg } from "./plot.ts";
import { initial, saveOptions } from "./route.ts";

const pairs = [
  [0, 1],
  [1, 2],
  [2, 0],
] as const;
const labels = sample.values;
const signs = (table: number[][]) => pairs.map(([i, j]) => table[i][j]);
const presets = [signs(sample.order), signs(sample.numeric), [0, 0, -1]];
const display = (sign: number) => (sign < 0 ? "−1" : sign > 0 ? "+1" : "0");

function drawGraph(results: number[], valid: boolean, description: string) {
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

function report(results: number[]) {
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
  const method = initial(params, "method", presets.length);
  // Three base-three digits encode the 27 possible choices of forward signs.
  const code = initial(params, "code", 27, -1);
  const results =
    code < 0 ? [...presets[method]] : pairs.map((_, k) => (Math.floor(code / 3 ** k) % 3) - 1);
  bar.innerHTML = pills(
    "method",
    "Comparison method",
    ["Natural sort", "Numeric control", "Illustrative ties"],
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
    <tbody>${rows.join("")}</tbody></table></div>`;

  function render(preset: number) {
    const verdict = report(results);
    element("arrows").innerHTML = drawGraph(results, verdict.valid, verdict.description);
    setCaption(verdict.title, verdict.description);
    element("kind").textContent =
      ["math.js 15.3.0", "Numeric order", "Synthetic ties"][preset] ?? "Edited signs";
    for (const [i, control] of Array.from(element("method").children).entries()) {
      control.setAttribute("aria-pressed", String(i === preset));
    }
    for (const [k, value] of results.entries()) {
      element<HTMLSelectElement>("sign-" + k).value = String(value);
      element("reverse-" + k).textContent = display(-value);
    }
  }

  for (const k of pairs.keys()) {
    const input = element<HTMLSelectElement>("sign-" + k);
    input.onchange = () => {
      results[k] = Number(input.value);
      const encoded = results.reduce((n, v, i) => n + (v + 1) * 3 ** i, 0);
      saveOptions({ code: encoded });
      render(-1);
    };
  }
  onPill("method", (i) => {
    results.splice(0, 3, ...presets[i]);
    saveOptions({ method: i });
    render(i);
  });
  render(code < 0 ? method : -1);
}
