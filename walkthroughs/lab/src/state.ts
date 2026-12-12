import { bar, stage, setCaption, choice, pills, onPill, select } from "./controls.ts";
import { initial, saveOptions } from "./route.ts";
import traces from "../data/albums.json";

// Keys encode operation prefixes. Each captured value contains the saved and
// loaded IDs, direct album color, original result, and patched result, in order.
const albumReads: Record<string, string> = traces;
export function beets(params: URLSearchParams) {
  const steps = params.get("steps");
  let path = steps !== null && Object.hasOwn(albumReads, steps) ? steps : "ml";
  const actions: Record<string, string> = {
    m: "Move to B",
    d: "Detach",
    l: "Reload",
    x: "Remove A",
    e: "Edit B",
  };
  const albumName: Record<string, string> = { A: "Album A", B: "Album B", "-": "None" };
  const values: Record<string, string> = {
    r: "Red",
    b: "Blue",
    g: "Green",
    "-": "No field",
    "!": "NotFoundError",
  };
  const disc = (id: string, color: string) => `
    <div class="music-record">
      <i aria-hidden="true" class="sleeve${color === "-" ? " absent" : ""}" data-color="${color}"></i>
      <span><b>Album ${id}</b>${color === "-" ? "Removed" : values[color]}</span>
    </div>`;
  const output = (title: string, value: string, css: string) =>
    `<div class="${css}"><small>${title}</small><b>${values[value]}</b></div>`;
  const button = (value: string, label: string, css = "") =>
    `<button class="${css}" type="button" data-step="${value}">${label}</button>`;
  const operations = Object.entries(actions).map(([key, label]) => button(key, label));
  bar.innerHTML = `<div class="music-controls" role="group" aria-label="Build a sequence">
      ${operations.join("")}
      ${button("undo", "Undo", "mutebtn")}
      ${button("reset", "Reset", "mutebtn")}
    </div>`;

  function render() {
    const [saved, visible, expected, original, patched] = albumReads[path];
    const status = (value: string) => (value === expected ? "pass" : "warn");
    for (const btn of bar.querySelectorAll("button")) {
      const key = btn.dataset.step!;
      btn.disabled = Object.hasOwn(actions, key)
        ? !Object.hasOwn(albumReads, path + key)
        : !path;
    }
    const sequence = Array.from(path, (key) => actions[key]).join(" → ");
    stage.innerHTML = `
      <div class="music">
        <div class="music-steps">
          <b>${path.length} / 6</b>
          <span>${sequence || "The track has already read the color from album A."}</span>
        </div>
        <div class="music-state">
          <div class="music-albums">
            ${disc("A", path.includes("x") ? "-" : "r")}
            ${disc("B", path.includes("e") ? "g" : "b")}
          </div>
          <div class="music-ids">
            <span>Saved in database</span><strong>${albumName[saved]}</strong>
            <span>Loaded by reader</span><strong>${albumName[visible]}</strong>
          </div>
        </div>
        <div class="music-output">
          ${output("Expected color", expected, "neutral")}
          ${output("Original", original, status(original))}
          ${output("Patch", patched, status(patched))}
        </div>
      </div>`;
    const headline =
      original === "!"
        ? "The old lookup throws"
        : original !== expected
          ? "The original keeps the old color"
          : "Both lookups agree";
    const detail =
      saved !== visible
        ? "Reload to pick up the saved album ID."
        : original === "!"
          ? "The track survives even when its album disappears."
          : original !== expected
            ? "The cache still points to A."
            : path.length === 6
              ? "Reset or undo to try another order."
              : "Each operation is available once, with two reloads.";
    setCaption(
      headline,
      saved !== visible && !Object.hasOwn(albumReads, path + "l")
        ? "Undo a step or reset to try another order."
        : detail,
    );
  }
  bar.querySelector<HTMLElement>(".music-controls")!.onclick = (e) => {
    if (!(e.target instanceof Element)) return;
    const key = e.target.closest("button")?.dataset.step;
    if (!key) return;
    const next = key === "undo" ? path.slice(0, -1) : key === "reset" ? "" : path + key;
    if (Object.hasOwn(albumReads, next)) {
      path = next;
      saveOptions({ steps: path });
      render();
    }
  };
  render();
}

export function mido(params: URLSearchParams) {
  let withMarker = initial(params, "marker", 2, 1);
  bar.innerHTML =
    pills("marker", "Closing behavior", ["Original", "Patch"], withMarker) +
    choice(
      "event",
      "Step",
      [
        "Two notes waiting",
        "Port closes",
        "Notes delivered",
        "First waiting read",
        "Second waiting read",
      ],
      initial(params, "event", 5, 3),
    );
  const part = (msg: string, style = "") =>
    '<span class="part ' + style + '">' + msg + "</span>";
  function render() {
    const n = +select("event").value;
    const q = n < 2 ? [part("Note on"), part("Note off")] : [];
    if (n > 0 && withMarker) q.push(part("Close marker", "pass"));
    const label = (s: string, x: string) =>
      '<div class="flowrow"><b>' + s + '</b><div class="parts">' + x + "</div></div>";
    const reader = (i: number) => {
      if (n < 2) return part("Ready");
      if (n === 2) return part(i ? "Read note off" : "Read note on");
      if (!withMarker) return part("Still waiting", "warn");
      if (i && n === 3) return part("Waiting");
      return part(i ? "Receive raises OSError" : "Iterator ends", "pass");
    };
    const msg = [
      "The device is open. Messages entered in this order.",
      withMarker
        ? "The marker goes after the notes."
        : "Closing the device alone adds nothing to the queue.",
      "Each note reaches one reader.",
      withMarker
        ? "The iterator sees the marker and passes it on before exiting."
        : "Nothing is left to wake either reader.",
      withMarker
        ? "The second reader sees the marker. The port remains closed."
        : "The device cannot send another message. Both readers are stuck.",
    ][n];
    stage.innerHTML =
      '<div class="race">' +
      label("Queue", q.join("") || part("Empty")) +
      label("Reader A", reader(0)) +
      label("Reader B", reader(1)) +
      "<p>" +
      msg +
      "</p></div>";
    setCaption("Illustrative schedule", n ? "Device closed" : "Device open");
  }
  function update() {
    saveOptions({ marker: withMarker, event: select("event").value });
    render();
  }
  onPill("marker", (i) => {
    withMarker = i;
    update();
  });
  select("event").onchange = update;
  render();
}
