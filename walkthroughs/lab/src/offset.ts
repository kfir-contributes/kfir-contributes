import type { Point } from "./plot.ts";

// Test the output against the source lines without computing their intersections.
// The two checks at a corner correspond to its two incident edges.
export function worstOffset(input: Point[], output: Point[], distance: number) {
  if (input.length !== output.length) throw new Error("Missing offset point");
  let error = 0;
  let vertex = 0;
  for (let i = 1; i < input.length; i++) {
    const dx = input[i][0] - input[i - 1][0];
    const dy = input[i][1] - input[i - 1][1];
    const length = Math.hypot(dx, dy);
    if (!length) throw new Error("Expected a nonzero edge");
    for (const j of [i - 1, i]) {
      const x = output[j][0] - input[j][0];
      const y = output[j][1] - input[j][1];
      const actual = (x * dy - y * dx) / length;
      const miss = Math.abs(actual - distance);
      if (!Number.isFinite(miss)) throw new Error("Invalid offset");
      if (miss > 0 && miss >= error) {
        error = miss;
        vertex = j;
      }
    }
  }
  return { error, vertex };
}

// Deliberately incomplete fix. Leave the measurements from both builds intact.
export function copyStart(line: Point[]) {
  return [...line.slice(0, -1), line[0]];
}

// A split on a straight side should move only across the side. Projection
// onto its direction detects motion that a perpendicular distance misses.
export function splitDisplacement(input: Point[], point: Point, distance: number) {
  const [[x, y], [x2, y2]] = input;
  const length = Math.hypot(x2 - x, y2 - y);
  if (!length) throw new Error("Expected a nonzero edge");
  const dx = (x2 - x) / length;
  const dy = (y2 - y) / length;
  return {
    target: [x + distance * dy, y - distance * dx],
    drift: Math.abs((point[0] - x) * dx + (point[1] - y) * dy),
  };
}
