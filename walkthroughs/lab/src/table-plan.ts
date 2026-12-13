// The root can read an empty row. Every internal node otherwise has just
// three choices of children. Take both, just the left or just the right.
type Group = {
  fields: number;
  cells: number;
  padding: number;
  pair?: readonly [Group, Group];
};

const leaf: Group = { fields: 1, cells: 0, padding: 0 };
const cache = new Map<string, Group>();

// Costs here exclude the parser's initial state and the all-absent mask.
// They are added exactly once, after the root has been selected.
function choose(fields: number, height: number): Group {
  if (fields === 1) return leaf;
  height = Math.min(height, fields - 1);
  const key = fields + "/" + height;
  const found = cache.get(key);
  if (found) return found;

  const capacity = 2 ** (height - 1);
  const first = Math.max(1, fields - capacity);
  const last = Math.min(fields - 1, capacity);
  let best: Group | undefined;
  for (let a = first; a <= last; a++) {
    const b = fields - a;
    const left = choose(a, height - 1);
    const right = choose(b, height - 1);
    // At each of the a - 1 joins inside the left group, any of the b later
    // terminals can follow all three reductions. The join itself has three
    // end-of-input reductions and 2b - 1 ways to enter the right group.
    const cells = left.cells + right.cells + 3 * (a - 1) * b + 2 * b + 2;
    const padding = left.padding + right.padding + fields + 2;
    if (!best || cells < best.cells || (cells === best.cells && padding < best.padding)) {
      best = { fields, cells, padding, pair: [left, right] };
    }
  }
  if (!best) throw new RangeError("Too few levels for the fields");
  cache.set(key, best);
  return best;
}

export function tablePlan(fields: number, height: number) {
  if (!Number.isInteger(fields) || fields < 2 || fields > 64) {
    throw new RangeError("Choose between two and 64 fields");
  }
  if (!Number.isInteger(height) || height < Math.ceil(Math.log2(fields)) || height >= fields) {
    throw new RangeError("Choose a feasible height for these fields");
  }

  const depths: number[] = [];
  function visit(group: Group, depth: number) {
    if (!group.pair) {
      depths.push(depth);
      return;
    }
    for (const child of group.pair) visit(child, depth + 1);
  }
  const root = choose(fields, height);
  visit(root, 0);
  return { depths, entries: root.cells + 2 * fields, masks: root.padding + fields };
}
