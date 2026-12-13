import counts from "../data/parse-counts.json" with { type: "json" };
import trees from "../data/token-trees.json" with { type: "json" };
import groupCounts from "../data/group-counts.json" with { type: "json" };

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

const samples: Record<string, number[]> = groupCounts;

export function sampleWord(word: string | null) {
  return word !== null && Object.hasOwn(samples, word) ? word : "ab";
}

// A group can contain a's, then b's, then c's. A descent requires a cut.
// Each remaining gap contributes one independent bit to the path number.
export function groupings(word: string) {
  if (!Object.hasOwn(samples, word)) throw new RangeError("Unknown sample word");
  const [earlier, patch] = samples[word];
  const gaps = Array.from(word.slice(1), (letter, i) => word[i] > letter);
  const optional = gaps.filter((required) => !required).length;
  const ways = 2 ** optional;

  function split(path: number) {
    if (!Number.isInteger(path) || path < 0 || path >= ways) {
      throw new RangeError("Unknown grouping");
    }
    let bit = ways;
    const groups = [word[0]];
    for (const [i, required] of gaps.entries()) {
      if (!required) bit /= 2;
      const selected = (path & bit) !== 0;
      if (required || selected) groups.push(word[i + 1]);
      else groups[groups.length - 1] += word[i + 1];
    }
    return groups;
  }

  return { earlier, patch, ways, required: gaps.length - optional, optional, split };
}
