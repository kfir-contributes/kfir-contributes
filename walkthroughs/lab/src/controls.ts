export function element<T extends HTMLElement = HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error("Missing element " + id);
  return found as T;
}
export const select = (id: string) => element<HTMLSelectElement>(id);
export const stage = element("stage");
export const bar = element("controls");

export function setCaption(title: string, comment: string) {
  const heading = document.createElement("b");
  const note = document.createElement("span");
  heading.textContent = title;
  note.textContent = comment;
  element("readout").replaceChildren(heading, note);
}

export function choice(id: string, label: string, items: string[], i = 0) {
  const opts = items.map(
    (v, n) => `<option value="${n}" ${n === i ? "selected" : ""}>${v}</option>`,
  );
  return `<label class="select">${label}<select id="${id}">${opts.join("")}</select></label>`;
}

export function pills(id: string, label: string, values: string[], i = 0) {
  const buttons = values.map(
    (v, n) => `<button type="button" aria-pressed="${n === i}" data-index="${n}">${v}</button>`,
  );
  return `<div role="group" aria-label="${label}" class="pills" id="${id}">${buttons.join("")}</div>`;
}

export function onPill(id: string, fn: (i: number) => void) {
  const group = element(id);
  group.onclick = (event) => {
    if (!(event.target instanceof Element)) return;
    const btn = event.target.closest("button");
    if (!btn) return;
    for (const b of group.children) b.setAttribute("aria-pressed", String(b === btn));
    fn(Number(btn.dataset.index));
  };
}
