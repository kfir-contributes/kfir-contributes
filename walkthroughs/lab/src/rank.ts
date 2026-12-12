// A compact model of move_rank. Missing values are null in the viewer.
// The scan is intentionally independent of the block implementation.
type Value = number | null;

export function scanRank(
  values: readonly Value[],
  end: number,
  width: number,
  minimum: number,
) {
  const current = values[end];
  if (current === null) return null;
  let balance = 0;
  let previous = 0;
  for (let i = Math.max(0, end + 1 - width); i < end; i++) {
    const x = values[i];
    if (x === null) continue;
    previous++;
    if (x < current) balance++;
    if (x > current) balance--;
  }
  if (previous + 1 < minimum) return null;
  return previous ? balance / previous : 0;
}

function checkWindow(width: number, minimum: number) {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(minimum) ||
    minimum < 1 ||
    minimum > width
  ) {
    throw new RangeError("Expected 1 <= minimum <= width");
  }
}

// In arrival order the nearest minimum - 1 earlier observations make
// the shortest possible interval ending at each candidate. The prefix
// before skip rebuilds the window but cannot produce new output.
export function lastRankable(
  positions: readonly number[],
  width: number,
  minimum: number,
  skip: number,
): number | null {
  checkWindow(width, minimum);
  for (let i = positions.length - 1; i >= minimum - 1; i--) {
    const last = positions[i];
    if (last < skip) break;
    if (last - positions[i + 1 - minimum] < width) return last;
  }
  return null;
}

export interface RankStep {
  score: Value;
  prior: number;
  below: number;
  tied: number;
  above: number;
  blockStart: number;
}

// Index zero is reserved for missing observations. Each tree entry holds
// the sum over the span ending at i whose length is the low bit of i.
function frequencies(values: readonly Value[]) {
  const sorted = [...new Set(values.filter((x) => x !== null))].sort((a, b) => a - b);
  const slots = new Map(sorted.map((x, i) => [x, i + 1]));
  const ids = values.map((x) => (x === null ? 0 : slots.get(x)!));
  const tree = new Int32Array(sorted.length + 1);
  function add(id: number, delta: number) {
    for (let i = id; i < tree.length; i += i & -i) tree[i] += delta;
  }
  function prefix(id: number) {
    let count = 0;
    for (let i = id; i > 0; i -= i & -i) count += tree[i];
    return count;
  }
  return { ids, add, prefix };
}

export function blockRanks(values: readonly Value[], width: number, minimum: number) {
  checkWindow(width, minimum);
  const result: RankStep[] = [];
  while (result.length < values.length) {
    const blockStart = Math.max(0, result.length + 1 - width);
    const overlap = result.length - blockStart;
    const block = values.slice(blockStart, blockStart + 2 * width);
    const { ids, add, prefix } = frequencies(block);
    let prior = 0;
    for (let i = 0; i < ids.length; i++) {
      if (i >= width && ids[i - width]) {
        add(ids[i - width], -1);
        prior--;
      }
      const id = ids[i];
      if (i >= overlap) {
        const below = prefix(id - 1);
        const atMost = prefix(id);
        const tied = atMost - below;
        const above = id ? prior - atMost : 0;
        let score = null;
        if (id && prior + 1 >= minimum) {
          score = prior ? (below + atMost) / prior - 1 : 0;
        }
        result.push({ score, prior, below, tied, above, blockStart });
      }
      if (id) {
        add(id, 1);
        prior++;
      }
    }
  }
  return result;
}
