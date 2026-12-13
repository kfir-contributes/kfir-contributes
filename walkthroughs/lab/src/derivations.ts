import counts from "../data/parse-counts.json" with { type: "json" };
import trees from "../data/token-trees.json" with { type: "json" };

export const forms = ["Empty steps", "Two rules", "Both"];
export const lengths = counts.map((row) => String(row.input.length));

// The first grammar has a single route. In the other two, each bit
// independently selects one of two named rules for one letter.
export function routeCount(size: number, form: number) {
  const row = counts[size];
  if (!Number.isInteger(size) || !row || !Number.isInteger(form) || !forms[form]) {
    throw new RangeError("Unknown grammar or input");
  }
  return form === 0 ? 1 : 2 ** row.input.length;
}

export function trace(size: number, form: number, path: number) {
  const routes = routeCount(size, form);
  if (!Number.isInteger(path) || path < 0 || path >= routes) {
    throw new RangeError("Unknown route");
  }
  const { input, before, after } = counts[size];
  const steps = Array.from(input, (letter, i) => {
    const bit = 1 << (input.length - i - 1);
    return { letter, right: Boolean(path & bit), alternate: form === 0 ? null : path ^ bit };
  });
  return { before: before[form], after: after[form], input, steps, routes };
}

export const order = ["Left first", "Right first"];

// Bits 0 and 1 indicate named tokens A and B. A quoted literal consumes
// the same character but normally leaves no child in the output tree.
export function tokenTree(left: number, right: number, first: number) {
  if (first !== 0 && first !== 1) throw new RangeError("Unknown declaration order");
  const row = trees.find(
    (item) =>
      item.left === left && item.right === right && item.first === (first ? "right" : "left"),
  );
  if (!row) throw new RangeError("Unknown pair of rules");
  const visible = (mask: number) => (mask & 1 ? "a" : "") + (mask & 2 ? "b" : "");
  return { ...row, expected: [visible(left), visible(right)] };
}
