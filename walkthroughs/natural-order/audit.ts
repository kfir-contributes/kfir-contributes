type Pair = readonly [number, number];
type Triple = readonly [number, number, number];

export type OrderAudit =
  | { ok: true; groups: readonly (readonly number[])[] }
  | { ok: false; kind: "invalid-result" | "sign-reversal"; indices: Pair }
  | { ok: false; kind: "reflexivity"; indices: readonly [number] }
  | { ok: false; kind: "transitivity"; indices: Triple };

/**
 * Check a deterministic comparator on a finite sample, allowing ties.
 * Groups and counterexamples refer to input positions, even for repeated values.
 * A transitivity witness [a,b,c] means a <= b, b <= c, but a > c.
 */
export function auditOrder<T>(
  values: readonly T[],
  compare: (a: T, b: T) => number,
): OrderAudit {
  // Earlier positions form ordered groups. All members of a group compare
  // equal and compare the same way with every other group.
  const groups: number[][] = [];
  const sign = (a: number, b: number) =>
    Math.sign(compare(values[a], values[b]));

  for (let x = 0; x < values.length; x++) {
    const self = sign(x, x);
    if (Number.isNaN(self))
      return { ok: false, kind: "invalid-result", indices: [x, x] };
    if (self !== 0) return { ok: false, kind: "reflexivity", indices: [x] };

    let slot = groups.length;
    let tied = false;
    for (const [index, group] of groups.entries()) {
      const first = group[0];
      let direction = 0;
      for (const member of group) {
        const forward = sign(member, x);
        const reverse = sign(x, member);
        if (Number.isNaN(forward)) {
          return { ok: false, kind: "invalid-result", indices: [member, x] };
        }
        if (Number.isNaN(reverse)) {
          return { ok: false, kind: "invalid-result", indices: [x, member] };
        }
        if (forward !== -reverse) {
          return { ok: false, kind: "sign-reversal", indices: [member, x] };
        }
        if (member === first) {
          direction = forward;
        } else if (forward !== direction) {
          // A tie was split. Name the two members by their signs against x.
          // If low < x, then x <= high == low fails. Otherwise high > x
          // contradicts high == low <= x.
          const [low, high] =
            forward < direction ? [member, first] : [first, member];
          const indices: Triple =
            Math.min(forward, direction) < 0 ? [x, high, low] : [high, low, x];
          return { ok: false, kind: "transitivity", indices };
        }
      }

      // Signs against x must be negatives, at most one tied group, then
      // positives. The first nonnegative sign determines the insertion point.
      if (slot !== groups.length && direction <= 0) {
        return {
          ok: false,
          kind: "transitivity",
          indices: [first, x, groups[slot][0]],
        };
      }
      if (slot === groups.length && direction >= 0) {
        slot = index;
        tied = direction === 0;
      }
    }
    if (tied) groups[slot].push(x);
    else groups.splice(slot, 0, [x]);
  }
  return { ok: true, groups };
}
