export const svg = (view: string, description: string, content: string) =>
  `<svg viewBox="${view}" role="img" aria-label="${description}" xmlns="http://www.w3.org/2000/svg">${content}</svg>`;
export const ink = "#172e47",
  good = "#007459",
  bad = "#b7401a",
  blue = "#1b4cb0";
export type Point = readonly number[];
export const grid = (key: string) => `
  <defs>
    <pattern id="grid-${key}" width="18" height="18" patternUnits="userSpaceOnUse">
      <path d="M0 18V0H18" fill="none" stroke="#dce8f1" stroke-width="1.1"/>
    </pattern>
  </defs>
  <rect width="100%" height="100%" fill="url(#grid-${key})" rx="8"/>`;

const asPoints = (points: Point[]) =>
  points.map(([x, y]) => x.toFixed(2) + "," + y.toFixed(2)).join(" ");
export const drawLine = (
  points: Point[],
  color: string,
  width: number,
  fill = "none",
  dash = "",
) =>
  `<polyline points="${asPoints(points)}" fill="${fill}" stroke="${color}" stroke-width="${width}"
    stroke-linejoin="round" stroke-dasharray="${dash}"/>`;

export const dot = ([x, y]: Point, color: string, r = 5) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}" stroke="white" stroke-width="1.7"/>`;

// A uniform scale keeps angles and radii intact. Flip y for SVG coordinates.
export function transform(points: Point[], w: number, h: number, pad: number) {
  const xs = points.map((p) => p[0]),
    ys = points.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const k = Math.min((w - 2 * pad) / (x1 - x0), (h - 2 * pad) / (y1 - y0));
  return {
    k,
    x0,
    x1,
    y0,
    y1,
    xy: ([x, y]: Point) => [w / 2 + k * (x - (x0 + x1) / 2), h / 2 - k * (y - (y0 + y1) / 2)],
  };
}
export const plot = (title: string, drawing: string, caption: string, cls: string) =>
  `<section class="plot"><b>${title}</b>${drawing}<small class="${cls}">${caption}</small></section>`;
