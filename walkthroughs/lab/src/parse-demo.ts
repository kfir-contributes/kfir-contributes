import { bar, choice, element, onPill, pills, select, setCaption, stage } from "./controls.ts";
import {
  forms,
  lengths,
  order,
  routeCount,
  tokenTree,
  trace,
  groupings,
  sampleWord,
} from "./derivations.ts";
import { drawTable } from "./table-demo.ts";
import { optionalFields, widths } from "./fields.ts";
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

function drawTokens(left: number, right: number, first: number, toggle: (bit: number) => void) {
  const row = tokenTree(left, right, first);
  const agrees = (result: string[]) => result.every((v, i) => v === row.expected[i]);
  function rule(name: string, mask: number, offset: number) {
    const cells = ["a", "b"].map((letter, i) => {
      const kept = Boolean(mask & (1 << i));
      return `<button type="button" aria-label="Keep ${letter} in the ${name} rule"
        aria-pressed="${kept}" id="keep-${offset + i}">${kept ? letter.toUpperCase() : '"' + letter + '"'}</button>`;
    });
    return `<div><b>${name} rule</b>${cells.join("")}</div>`;
  }
  function result(label: string, tree: string[]) {
    return `<div><b>${label}</b><output class="${agrees(tree) ? "after" : "before"}">${tree.map((s) => s || "–").join(" · ")}</output></div>`;
  }
  stage.innerHTML = `<div class="parse-demo token-demo">
    <p>Read <code>ab-ab</code>. Each rule reads one side of the dash.</p>
    <div class="token-rules">${rule("Left", left, 0)}${rule("Right", right, 2)}</div>
    <p>Press a letter to keep it by name or drop it as a quoted literal.</p>
    <div class="parse-counts">
      ${result("Original", row.original)}${result("Earlier patch", row.previous)}${result("Patch", row.patch)}
    </div>
    <p>Each pair shows the left and right results. A dash means no letters were kept.</p></div>`;
  for (let i = 0; i < 4; i++) {
    const id = "keep-" + i;
    element(id).onclick = () => {
      toggle(i);
      element(id).focus({ preventScroll: true });
    };
  }
  setCaption(
    agrees(row.previous) ? "Same output" : "Earlier bug",
    agrees(row.previous)
      ? "Both rules keep the same letters. Change just one rule to expose the earlier bug."
      : `The earlier patch used the ${row.first} rule’s choices for both sides. Swap the order to see why.`,
  );
}

function drawGroups(word: string, path: number, change: (next: string, path: number) => void) {
  const { earlier, patch, ways, split, optional, required } = groupings(word);
  const pieces = split(path);
  const next = (c: string) => (c === "a" ? "b" : c === "b" ? "c" : "a");
  const letters = Array.from(
    word,
    (c, i) =>
      `<button type="button" id="group-letter-${i}"
      aria-label="Letter ${i + 1} is ${c}. Change to ${next(c)}">${c}</button>`,
  );
  stage.innerHTML = `<div class="parse-demo group-demo">
    <p>Letters within a group stay in alphabetical order. Press a letter to change it.</p>
    <div class="group-input">
      <div role="group" aria-label="Input letters">${letters.join("")}</div>
      <button type="button" id="reverse-word" ${word.length === 1 ? "disabled" : ""}>Reverse</button>
    </div>
    <div class="parse-tree">
      <code>${pieces.join(" | ")}</code><span>Grouping ${path + 1} of ${ways}</span>
      <button type="button" id="next-group" ${ways === 1 ? "disabled" : ""}>Next grouping</button>
    </div>
    <div class="parse-counts">${score("Earlier patch", earlier, ways)}${score("Expected", ways, ways)}${score("New patch", patch, ways)}</div>
  </div>`;

  function bind(id: string, value: string, index = 0) {
    element(id).onclick = () => {
      change(value, index);
      element(id).focus({ preventScroll: true });
    };
  }
  for (let i = 0; i < word.length; i++) {
    const id = "group-letter-" + i;
    bind(id, word.slice(0, i) + next(word[i]) + word.slice(i + 1));
  }
  bind("reverse-word", [...word].reverse().join(""));
  bind("next-group", word, (path + 1) % ways);

  const title = `${required} forced ${required === 1 ? "break" : "breaks"}`;
  setCaption(title, explainGroups(word, optional));
}

function explainGroups(word: string, optional: number) {
  if (word === "ab") {
    return "The letters can stay together or split. Reverse the word to see why the order matters.";
  }
  if (word === "ba") {
    return "A group cannot go from b back to a. The two letters must be in separate groups.";
  }
  if (word.length === 1)
    return "One letter leaves no gap to split. Add a letter to try more groupings.";
  if (optional === 0)
    return "The letters go backwards at every gap. Each one needs a group of its own.";
  if (optional === 1) return "One gap can be split or joined. The other breaks are forced.";
  return `Each of the ${optional} optional breaks doubles the count. A step backwards forces a break.`;
}

function drawFields(width: number, mask: number, change: (value: number) => void) {
  const plan = optionalFields(width);
  const word = plan.word(mask);
  const positions = plan.read(word)!;
  const buttons = positions.map((field, i) => {
    const letter = plan.alphabet[i];
    const label = field ? `${letter} at position ${field.start}` : `${letter} omitted`;
    return `<button type="button" id="field-${i}" aria-label="${label}" aria-pressed="${!!field}">
        ${letter}<span>${field?.start ?? "–"}</span></button>`;
  });
  const shared = plan.after < plan.before;
  const count = (label: string, number: number, color = "") =>
    `<div><b>${label}</b><output class="${color}">${number.toLocaleString("en-US")}</output></div>`;
  stage.innerHTML = `<div class="parse-demo field-demo">
    <p>Choose letters. The numbers show their positions in the input, starting at zero.</p>
    <div class="field-letters" role="group" aria-label="Optional letters">${buttons.join("")}</div>
    <div class="parse-tree">
      <code>${word || "Empty input"}</code>
      <div class="field-actions">
        <button type="button" id="fields-none">None</button>
        <button type="button" id="fields-all">All</button>
        <button type="button" id="fields-invert">Invert</button>
      </div>
    </div>
    <div class="parse-counts">
      ${count("Rules before", plan.before, shared ? "before" : "")}
      ${count("Rules on fork", plan.after, shared ? "after" : "")}
      ${count("Valid inputs", plan.inputs)}
    </div></div>`;

  function bind(id: string, next: number) {
    element(id).onclick = () => {
      change(next);
      element(id).focus({ preventScroll: true });
    };
  }
  for (let i = 0; i < width; ++i) bind("field-" + i, mask ^ (1 << i));
  bind("fields-none", 0);
  bind("fields-all", plan.inputs - 1);
  bind("fields-invert", mask ^ (plan.inputs - 1));

  const summary = shared
    ? `${width} named fields + ${width - 1} joins × 3 choices + 1 empty choice = ${plan.after} rules.`
    : `Both versions keep all ${plan.inputs} selections inline and add ${width} named ${width === 1 ? "field" : "fields"}.`;
  setCaption(`${word.length} of ${width} selected`, summary);
}

export function lark(
  params: URLSearchParams,
  show: (lesson: "trees" | "fields" | "tables") => void,
) {
  const tokenMode = forms.length;
  const groupMode = tokenMode + 1;
  const fieldMode = groupMode + 1;
  const tableMode = fieldMode + 1;
  let form = initial(params, "form", tableMode + 1);
  let field = initial(params, "field", 65, 64) || 64;
  const requested = initial(params, "cap", 64, 8);
  let cap = requested >= 6 ? requested : 8;
  const describe = () =>
    show(form === fieldMode ? "fields" : form === tableMode ? "tables" : "trees");
  let width = initial(params, "width", widths.length + 1, widths.length) || widths.length;
  let mask = initial(params, "mask", 1 << width, 0b010101010101 & ((1 << width) - 1));
  let word = sampleWord(params.get("word"));
  let grouping = form === groupMode ? initial(params, "path", groupings(word).ways) : 0;
  let left = initial(params, "left", 4, 1);
  let right = initial(params, "right", 4, 2);
  let size = initial(params, "size", lengths.length, lengths.length - 1);
  let path = form >= tokenMode ? 0 : initial(params, "path", routeCount(size, form));
  bar.innerHTML =
    pills("grammar", "Grammar", [...forms, "Tokens", "Groups", "Fields", "Tables"], form) +
    choice("field-width", "Width", widths, width - 1) +
    choice("letters", "Letters", lengths, size) +
    choice("word-size", "Letters", lengths.slice(0, 5), word.length - 1) +
    choice("rule-order", "Order", order, initial(params, "order", order.length));
  const letters = select("letters");
  const wordSize = select("word-size");
  const fieldWidth = select("field-width");
  fieldWidth.onchange = () => {
    width = Number(fieldWidth.value) + 1;
    mask &= (1 << width) - 1;
    draw(true);
  };
  const declaration = select("rule-order");
  declaration.onchange = () => draw(true);

  function draw(update: boolean) {
    letters.closest("label")!.hidden = form >= tokenMode;
    wordSize.closest("label")!.hidden = form !== groupMode;
    declaration.closest("label")!.hidden = form !== tokenMode;
    fieldWidth.closest("label")!.hidden = form !== fieldMode;
    if (form === tableMode) {
      drawTable(field, cap, (nextField, nextCap) => {
        field = nextField;
        cap = nextCap;
        saveOptions({ form, field, cap });
      });
      if (update) saveOptions({ form, field, cap });
      return;
    }
    if (form === fieldMode) {
      drawFields(width, mask, (next) => {
        mask = next;
        draw(true);
      });
      if (update) saveOptions({ form, width, mask });
      return;
    }
    if (form === groupMode) {
      drawGroups(word, grouping, (newWord, newPath) => {
        word = newWord;
        grouping = newPath;
        draw(true);
      });
      if (update) saveOptions({ form, word, path: grouping });
      return;
    }
    if (form === tokenMode) {
      drawTokens(left, right, +declaration.value, (i) => {
        if (i < 2) left ^= 1 << i;
        else right ^= 1 << (i - 2);
        draw(true);
      });
      if (update) saveOptions({ form, left, right, order: declaration.value });
      return;
    }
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
    describe();
    if (form === 0) path = 0;
    draw(true);
  });
  wordSize.onchange = () => {
    const length = +wordSize.value + 1;
    word = (word + "abcab".slice(word.length)).slice(0, length);
    grouping = 0;
    draw(true);
  };
  letters.onchange = () => {
    const next = +letters.value;
    // Adding or removing letters at the end keeps earlier choices intact.
    path = next > size ? path << (next - size) : path >> (size - next);
    size = next;
    draw(true);
  };
  describe();
  draw(false);
}
