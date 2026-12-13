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

// The long inputs consist of zeroes, an optional gap at position zero
// and four known arrivals. Collapse the zero run into one count. Appending
// 125 more observations cannot change any of these four windows.
export function wideRank(
  width: number,
  leadingGap: boolean,
  arrivals: readonly number[],
  step: number,
) {
  checkWindow(width, width);
  if (!Number.isInteger(step) || step < 0 || step >= arrivals.length || step >= width) {
    throw new RangeError("Expected a window ending in the recorded prefix");
  }
  const value = arrivals[step];
  const missing = width > 1 && leadingGap && step === 0 ? 1 : 0;
  const zeros = width - 1 - step - missing;
  let below = value > 0 ? zeros : 0;
  let above = value < 0 ? zeros : 0;
  for (const x of arrivals.slice(0, step)) {
    if (x < value) below++;
    if (x > value) above++;
  }
  const tied = width - 1 - missing - below - above;
  const score = missing ? null : width === 1 ? 0 : Math.fround((below - above) / (width - 1));
  return { value, missing, below, tied, above, score };
}

// For a full window, a gap at position 0 rules out the first width
// endpoints of each period. Count complete periods and the trailing one.
function fullWindows(stop: number, width: number, spacing: number) {
  if (spacing === 0) return Math.max(0, stop - width + 1);
  const perPeriod = Math.max(0, spacing - width);
  return Math.floor(stop / spacing) * perPeriod + Math.max(0, (stop % spacing) - width);
}

// Model a block after the native size checks. Endpoints in its overlap
// already have results. No values or ranks are needed to predict the route.
export function gapBlocks(length: number, width: number, spacing: number, limit: number) {
  if (
    ![length, width, spacing, limit].every(Number.isSafeInteger) ||
    width < 1 ||
    length < width ||
    spacing < 0 ||
    limit < 0
  ) {
    throw new RangeError("Expected a window that fits and nonnegative spacing and limit");
  }
  const blocks: { count: number; method: "skip" | "scan" | "sort" }[] = [];
  for (let first = width - 1; first < length; ) {
    const start = first + 1 - width;
    const stop = Math.min(length, start + 2 * width);
    const count = fullWindows(stop, width, spacing) - fullWindows(first, width, spacing);
    const gaps = spacing > 0 && Math.ceil(stop / spacing) > Math.ceil(start / spacing);
    const method = count === 0 ? "skip" : gaps && count <= limit ? "scan" : "sort";
    blocks.push({ count, method });
    first = stop;
  }
  return blocks;
}
