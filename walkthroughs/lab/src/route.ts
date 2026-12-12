// Fragment values are untrusted. Keep them out of HTML and accept only valid
// choices for the current example. Controls replace the current history entry
// so Back still goes to the last chapter.
export function readRoute(fragment: string, ids: readonly string[]) {
  const [id, query = ""] = fragment.slice(1).split("?", 2);
  const index = ids.indexOf(id);
  return index < 0
    ? { index: 0, params: new URLSearchParams() }
    : { index, params: new URLSearchParams(query) };
}

export function indexInRange(value: string | null, count: number, fallback: number): number {
  if (value === null || !/^(0|[1-9]\d*)$/.test(value)) return fallback;
  const n = Number(value);
  return n < count ? n : fallback;
}

export function initial(params: URLSearchParams, key: string, count: number, fallback = 0) {
  return indexInRange(params.get(key), count, fallback);
}

export function saveOptions(values: Record<string, number | string>) {
  const id = document.querySelector<HTMLSelectElement>("#choose")!.value;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) params.set(key, String(value));
  history.replaceState(null, "", "#" + id + "?" + params);
}
