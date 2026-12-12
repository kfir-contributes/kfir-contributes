import { bad, good, ink, svg } from "./plot.ts";

// All horizontal positions are original 512-pixel viewport coordinates.
// The cropped vertical band shows only the row of the final target.
export function viewport(width: number, x: number) {
  const center = (512 + width) / 2;
  const sidebar = Math.abs(width);
  const left = width > 0 ? 0 : 512 - sidebar;
  const offset = x - center;
  const ticks = Array.from({ length: 31 }, (_, n) => {
    const t = (n + 1) * 16;
    const h = t % 64 ? 5 : 11;
    return `M${t} 0v${h} M${t} 172v-${h}`;
  }).join(" ");
  const panel = sidebar
    ? `<rect x="${left}" width="${sidebar}" height="172" fill="#d1ddec"/>
       <path d="M${left + 12} 21h${sidebar - 24}m-${sidebar - 24} 12h${sidebar - 24}" stroke="#7087a1" stroke-width="3.5" stroke-linecap="round"/>`
    : "";
  const gap = offset
    ? `<path d="M${x} 114v22m0-8H${center}m0-14v22" stroke="${bad}" stroke-width="3" fill="none"/>`
    : "";
  const status = offset
    ? "misses the visible center by " + Math.abs(offset) + " pixels"
    : "lands on the visible center";
  return svg(
    "0 0 512 172",
    "Target at pixel " + x + " " + status + ".",
    `<path fill="#f2f7fa" d="M0 0H512V172H0Z"/>
    <path d="${ticks}" stroke="#a7bacc" stroke-width="2"/>
    <path d="M0 78H512" stroke="#cad7e5" stroke-width="1.5"/>
    ${panel}
    <path d="M${center} 3V169" stroke="${ink}" stroke-width="2.6" stroke-dasharray="6 6"/>
    <circle cx="${center}" cy="78" r="21" stroke="${ink}" stroke-width="3.5" fill="#fff"/>
    <circle cx="${x}" cy="78" r="12" fill="${offset ? bad : good}" stroke="white" stroke-width="2"/>
    ${gap}`,
  );
}
