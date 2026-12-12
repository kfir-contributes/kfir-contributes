import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import data from "../data/flights.json" with { type: "json" };
import { viewport } from "../src/flight-plot.ts";
import { bad, good, ink } from "../src/plot.ts";

const { width, x, lng } = data.control.find((o) => o.width === 80);
const center = (512 + width) / 2;
const middle = data.stopped.find((s) => s.ms === 50);

function panel(left, target, title, subtitle, color) {
  const drawing = viewport(width, target).replace(
    "<svg ",
    '<svg y="70" width="512" height="172" ',
  );
  return `<g transform="translate(${left} 0)">
    <text y="45" font-weight="700" font-size="26">${title}</text>
    ${drawing}
    ${target !== center ? `<text x="${center + 15}" y="204" fill="${color}" font-size="20" font-weight="600">${center - x} px</text>` : ""}
    <text y="281" fill="${color}" font-size="24" font-weight="700">${subtitle}</text>
  </g>`;
}

const file = new URL("../../flight.svg", import.meta.url);
const chart =
  `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-labelledby="title description" width="1120" height="357" viewBox="0 0 1120 357">
  <title id="title">A sidebar shifts the center of the visible map</title>
  <desc id="description">At ${middle.ms} ms the original flight stops at longitude ${middle.lng}. With cancellation removed the target ends at x=${x}. The patch places it at x=${center}, centered in the remaining space.</desc>
  <rect width="1120" height="357" rx="12" fill="#fff"/>
  <g font-family="system-ui, sans-serif" fill="${ink}">
    ${panel(28, x, "Continue with the old center", `Target x = ${x}  ·  center ${lng}° E`, bad)}
    ${panel(580, center, "Center on the visible map", `Target x = ${center}  ·  center ${data.target.lng}° E`, good)}
    <text x="28" y="330" font-size="20">The dot marks the destination. The ring marks the center after the ${width} px sidebar opens.</text>
  </g>
</svg>
`.replace(/[ \t]+$/gm, "");
if (process.argv.includes("--write")) await writeFile(file, chart);
else assert.equal(await readFile(file, "utf8"), chart);
