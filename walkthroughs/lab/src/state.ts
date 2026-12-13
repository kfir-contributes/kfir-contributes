import { bar, element, stage, setCaption, choice, pills, onPill, select } from "./controls.ts";
import { initial, saveOptions } from "./route.ts";
import traces from "../data/albums.json";
import callbacks from "../data/midi-callbacks.json";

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
  let mode = initial(params, "mode", 2);
  let withMarker = initial(params, "marker", 2, 1);
  let step = initial(params, "event", 5, 3);
  let revision = initial(params, "revision", 3, 1);
  let stop = initial(params, "stop", 4, 1);

  const part = (msg: string, style = "") =>
    '<span class="part ' + style + '">' + msg + "</span>";
  const label = (name: string, items: string) =>
    '<div class="flowrow"><b>' + name + '</b><div class="parts">' + items + "</div></div>";

  function callback() {
    const versions = [callbacks.original, callbacks.first, callbacks.revised];
    const result = versions[revision][stop];
    const heard = result.heard.map((note) =>
      note === "marker"
        ? part("Close marker", "warn")
        : part("Note " + note, Number(note) > stop + 1 ? "warn" : "pass"),
    );
    const pending = result.pending.map((note) => part("Note " + note));
    const driver = result.reinstalled
      ? part("Tried to register after deletion", "warn")
      : part("No calls after deletion", "pass");
    const summary = [
      "The loop keeps delivering notes even if the callback closes the port.",
      "The loop gives the private marker to the callback. Readers can miss the shutdown signal.",
      "Delivery stops when the callback closes the port. Readers can still pick up the marker.",
    ][revision];
    stage.innerHTML =
      '<div class="race">' +
      label("Handler", heard.join("")) +
      label("Remaining", pending.join("") || part("No notes")) +
      label("Driver", driver) +
      "<p>" +
      summary +
      "</p></div>";
    setCaption("Four notes queued", "Close on note " + (stop + 1));
  }

  function readers() {
    const n = step;
    const q = n < 2 ? [part("Note on"), part("Note off")] : [];
    if (n > 0 && withMarker) q.push(part("Close marker", "pass"));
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
    if (mode) {
      saveOptions({ mode, revision, stop });
      callback();
    } else {
      saveOptions({ marker: withMarker, event: step });
      readers();
    }
  }

  function controls() {
    const fields = element("midi-fields");
    if (mode) {
      fields.innerHTML =
        choice("revision", "Version", ["Original", "First patch", "Revised"], revision) +
        choice("stop", "Close on", ["Note 1", "Note 2", "Note 3", "Note 4"], stop);
      select("revision").onchange = () => {
        revision = +select("revision").value;
        update();
      };
      select("stop").onchange = () => {
        stop = +select("stop").value;
        update();
      };
    } else {
      fields.innerHTML =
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
          step,
        );
      onPill("marker", (i) => {
        withMarker = i;
        update();
      });
      select("event").onchange = () => {
        step = +select("event").value;
        update();
      };
    }
  }
  bar.innerHTML =
    pills("scenario", "MIDI example", ["Readers", "Callback"], mode) +
    '<div id="midi-fields"></div>';
  onPill("scenario", (i) => {
    mode = i;
    controls();
    update();
  });
  controls();
  if (mode) callback();
  else readers();
}
