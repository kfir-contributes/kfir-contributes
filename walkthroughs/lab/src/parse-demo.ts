import { bar, choice, element, onPill, pills, select, setCaption, stage } from "./controls.ts";
import { forms, lengths, routeCount, trace } from "./derivations.ts";
import { initial, saveOptions } from "./route.ts";

function branch(right: boolean) {
  const lane = (lower: boolean) => {
    const y = lower ? 46 : 12;
    return `<g class="${lower === right ? "chosen" : ""}">
      <path d="M0 29 C15 29 17 ${y} 32 ${y} S49 29 64 29"/>
      <circle cx="32" cy="${y}" r="10"/>
      <text x="32" y="${y + 4}">${lower ? "R" : "L"}</text></g>`;
  };
  return `<svg viewBox="0 0 64 58" aria-hidden="true">${lane(false)}${lane(true)}</svg>`;
}

const single = `<svg viewBox="0 0 64 58" aria-hidden="true">
    <path class="empty-loop" d="M30 35 C-5 -7 69 -7 34 35 M32 25 L33 36 43 30"/>
    <path class="consume" d="M0 38H64"/><circle class="token" cx="32" cy="38" r="6"/></svg>`;

function score(label: string, value: number, valid: number) {
  return `<div><b>${label}</b><output class="${value === valid ? "after" : "before"}">${value}</output></div>`;
}

export function lark(params: URLSearchParams) {
  let form = initial(params, "form", forms.length);
  let size = initial(params, "size", lengths.length, lengths.length - 1);
  let path = initial(params, "path", routeCount(size, form));
  bar.innerHTML =
    pills("grammar", "Grammar", forms, form) + choice("letters", "Letters", lengths, size);
  const letters = select("letters");

  function draw(update: boolean) {
    const { before, after, steps, input, routes } = trace(size, form, path);
    const cells = steps
      .map(({ letter, right, alternate }, i) =>
        alternate === null
          ? `<div>${letter}${single}</div>`
          : `<button type="button" id="lane-${i}" aria-pressed="${right}"
             aria-label="Use right rule for ${letter}">${letter}<span aria-hidden="true">L</span>${branch(right)}</button>`,
      )
      .join("");
    stage.innerHTML = `<div class="parse-demo">
      <p>${form === 0 ? "Each dashed loop is an extra empty step." : "Choose L or R for each letter by pressing it."}</p>
      <div class="parse-track">${cells}</div>
      <div class="parse-tree"><code>start → ${[...input].join(" ")}</code><span>Path ${path + 1} of ${routes}</span></div>
      <div class="parse-counts">${score("Original", before, routes)}${score("Keep one tree", 1, routes)}${score("Patch", after, routes)}</div>
    </div>`;
    for (const [i, step] of steps.entries()) {
      const alternate = step.alternate;
      if (alternate === null) continue;
      const id = "lane-" + i;
      element(id).onclick = () => {
        path = alternate;
        draw(true);
        element(id).focus({ preventScroll: true });
      };
    }
    const note = [
      "Each letter belongs to one group. Taking empty steps adds no information.",
      "Two different rules can read each letter. Keeping just one tree discards valid choices.",
      "An empty alternative doubled the reported count. The patch preserves every real choice.",
    ][form];
    setCaption(routes === 1 ? "One valid path" : `${routes} valid paths`, note);
    if (update) saveOptions({ form, size, path });
  }
  onPill("grammar", (value) => {
    form = value;
    if (form === 0) path = 0;
    draw(true);
  });
  letters.onchange = () => {
    const next = +letters.value;
    // Adding or removing letters at the end keeps earlier choices intact.
    path = next > size ? path << (next - size) : path >> (size - next);
    size = next;
    draw(true);
  };
  draw(false);
}
