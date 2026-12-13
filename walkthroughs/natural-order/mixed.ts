export type Scalar = boolean | bigint | number;

/** A control for Boolean and finite numeric primitives. Compare the type
 * of a numeric value only after establishing equality of the values. */
export function compareScalar(a: Scalar, b: Scalar): number {
  if (
    (typeof a === "number" && !Number.isFinite(a)) ||
    (typeof b === "number" && !Number.isFinite(b))
  ) {
    throw new RangeError("Expected finite numbers");
  }
  if (typeof a === "boolean") {
    return typeof b === "boolean" ? Number(a) - Number(b) : -1;
  }
  if (typeof b === "boolean") return 1;
  if (a === b) return 0;

  // Relational comparison handles mixed bigint/number values directly.
  // Converting both to number first could erase an integer difference.
  if (a < b) return -1;
  if (a > b) return 1;
  return typeof a === "bigint" ? -1 : 1;
}

/** Control for the type-name fallback on the same domain. It agrees
 * with math.js on the small integers in the dispatch experiment. */
export function compareWithNames(a: Scalar, b: Scalar): number {
  const order = compareScalar(a, b);
  if ((typeof a === "boolean") !== (typeof b === "boolean")) {
    return typeof a < typeof b ? -1 : 1;
  }
  return order;
}
