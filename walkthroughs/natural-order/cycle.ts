type Compare<T> = (left: T, right: T) => number;

interface Vertex<T> {
  readonly value: T;
  readonly greater: Set<Vertex<T>>;
}

/** Find a < b < c < a using only pairs whose reverse signs agree. */
export function findStrictCycle<T>(
  samples: readonly T[],
  compare: Compare<T>,
): readonly [T, T, T] | undefined {
  const vertices: Vertex<T>[] = [];

  for (const value of samples) {
    const current: Vertex<T> = { value, greater: new Set() };
    for (const other of vertices) {
      const forward = compare(other.value, value);
      const reverse = compare(value, other.value);
      // A one-sided comparison could otherwise masquerade as a cycle.
      if (forward < 0 && reverse > 0) other.greater.add(current);
      if (forward > 0 && reverse < 0) current.greater.add(other);
    }
    vertices.push(current);
  }

  for (const a of vertices) {
    for (const b of a.greater) {
      for (const c of b.greater) {
        if (c.greater.has(a)) return [a.value, b.value, c.value];
      }
    }
  }
  return undefined;
}
