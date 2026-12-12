import { bar, choice, onPill, pills, select, setCaption, stage, element } from "./controls.ts";
import { blockRanks, lastRankable, scanRank } from "./rank.ts";
import { initial, saveOptions } from "./route.ts";
import timings from "../data/rank-times.json";

const sequence = [4, 1, 3, 4, null, 2, 2, 6, 1, 2];
const width = 4;
const minima = [1, 3, 4];

function format(score: number | null) {
  return score === null ? "NaN" : String(+score.toFixed(3));
}

function showWindow(end: number, minimum: number) {
  const direct = scanRank(sequence, end, width, minimum);
  const step = blockRanks(sequence, width, minimum)[end];
  const { prior, below, tied, above, score, blockStart } = step;
  const first = Math.max(0, end + 1 - width);
  const current = sequence[end];
  const cells = sequence.map((x, i) => {
    const state = i === end ? "now" : i >= first && i < end ? "active" : "outside";
    return `<li class="${state}"${i === end ? ' aria-current="step"' : ""}><small>${i + 1}</small><b>${x ?? "–"}</b></li>`;
  });
  let reason = "";
  if (current === null) reason = "The newest value is missing.";
  else if (prior + 1 < minimum)
    reason = `Only ${prior + 1} of ${minimum} required values are present.`;
  else if (!prior) reason = "A single value gets the middle rank.";
  const scan = reason || `(${below} lower − ${above} higher) ÷ ${prior}`;
  const tree =
    reason || `(${below} lower + ${below + tied} at or below ${current}) ÷ ${prior} − 1`;
  function output(name: string, value: number | null, explanation: string) {
    return `<div><h3>${name}</h3><output>${format(value)}</output><p>${explanation}</p></div>`;
  }
  stage.innerHTML = `<div class="rank-window">
    <ol aria-label="Values by position">${cells.join("")}</ol>
    <p>Blue marks the newest value. Light blue marks its history. A dash marks a missing value.</p>
    </div>
    <div class="rank-scores">${output("Direct scan", direct, scan)}${output("Frequency tree", score, tree)}</div>`;
  const caption =
    reason || `${below} lower, ${tied} tied, ${above} higher among earlier values.`;
  setCaption(
    `Positions ${first + 1}–${end + 1}`,
    end === 2 * width
      ? `A new block starts at position ${blockStart + 1}. The three preceding values carry over.`
      : caption,
  );
}

// One overlapping block. The first three observations are history. Keep
// the values fixed so that only the spacing of the gaps changes.
const sample = [4, 1, 3, 4, 3, 2, 2, 1];
const firstOnly = (1 << 0) | (1 << 3) | (1 << 7);

function showGaps(mask: number, minimum: number, toggle: (i: number) => void) {
  const skip = width - 1;
  const values = sample.map((x, i) => (mask & (1 << i) ? x : null));
  const positions = values.flatMap((x, i) => (x === null ? [] : [i]));
  const last = lastRankable(positions, width, minimum, skip);
  const hits = values.map((_, i) => i >= skip && scanRank(values, i, width, minimum) !== null);
  const cells = values.map((value, i) => {
    const label = `Position ${i + 1}, value ${sample[i]}`;
    const state = i < skip ? "history" : hits[i] ? "ranked" : "empty";
    const result = i < skip ? "" : hits[i] ? "✓" : "×";
    return `<li class="${state}"><small>${i + 1}</small>
      <button type="button" aria-label="${label}" aria-pressed="${value !== null}">${value ?? "–"}</button>
      <span aria-label="${hits[i] ? "Rank available" : "No new rank"}">${result}</span></li>`;
  });
  stage.innerHTML = `<div class="rank-window rank-gaps">
    <div class="gap-labels"><b>History</b><b>New positions</b></div>
    <ol aria-label="Toggle each observation">${cells.join("")}</ol>
    <p>Tap a value to replace it with a gap. Tap again to restore it.</p>
    <p>✓ marks a position the direct scan can rank in a four-place window.</p></div>`;
  const buttons = stage.querySelectorAll<HTMLButtonElement>(".rank-gaps button");
  buttons.forEach((button, i) => {
    button.onclick = () => {
      toggle(i);
      stage
        .querySelectorAll<HTMLButtonElement>(".rank-gaps button")
        [i].focus({ preventScroll: true });
    };
  });
  if (last === null) {
    setCaption(
      "Skip the sort",
      "No new position qualifies. Earlier results in the history have already been written.",
    );
  } else {
    const start = Math.max(0, last + 1 - width);
    const count = positions.filter((i) => i >= start && i <= last).length;
    const reason =
      positions.at(-1) !== last
        ? "Checking only the final value would lose this result."
        : "One qualifying position is enough to require sorting.";
    setCaption(
      "Sort the block",
      `Position ${last + 1} qualifies with ${count} of 4 values present. ${reason}`,
    );
  }
}

function showTimings(dataset: number, size: number) {
  const [old, patch, pandas] = timings.series[dataset].rows[size];
  const slowest = Math.max(old, patch, pandas);
  function bar(name: string, ms: number, kind: string) {
    return `<div><span>${name}</span><progress class="${kind}" max="${slowest}" value="${ms}" aria-label="${name} median time in milliseconds"></progress><b>${ms.toFixed(3)} ms</b></div>`;
  }
  stage.innerHTML = `<div class="rank-times">
    <h3>32,768 values · median of six runs</h3>
    ${bar("Original", old, "original")}${bar("Patch", patch, "candidate")}${bar("pandas", pandas, "reference")}
    <p>Shorter is faster. All three used the same array. The pandas time excludes normalization.</p>
    </div>`;
  const window = timings.widths[size];
  setCaption(
    window < 512 ? "Same scan" : `${(old / patch).toFixed(1)}× speedup`,
    `Recorded on Linux with a minimum of ${(window / 2).toLocaleString("en-US")} valid values. Times vary by machine.`,
  );
}

export function ranks(params: URLSearchParams) {
  let view = initial(params, "view", 3);
  let mask = initial(params, "mask", 1 << sample.length, firstOnly);
  bar.innerHTML =
    pills("rank-mode", "Example", ["Slide window", "Linux timings", "Missing data"], view) +
    '<span id="rank-inputs" class="rank-inputs">' +
    choice(
      "rank-step",
      "Step",
      sequence.map((_, i) => String(i + 1)),
      initial(params, "step", sequence.length, 3),
    ) +
    choice("rank-min", "Minimum", minima.map(String), initial(params, "min", minima.length)) +
    '</span><span id="time-inputs" class="rank-inputs">' +
    choice(
      "rank-data",
      "Data",
      timings.series.map((row) => row.label),
      initial(params, "data", timings.series.length),
    ) +
    choice(
      "rank-size",
      "Window",
      timings.widths.map(String),
      initial(params, "size", timings.widths.length, timings.widths.length - 1),
    ) +
    '</span><span id="gap-inputs" class="rank-inputs">' +
    choice("gap-min", "Minimum", ["1", "2", "3", "4"], initial(params, "need", width, 1)) +
    '<button id="gap-reset" type="button">Reset gaps</button></span>';
  const step = select("rank-step"),
    min = select("rank-min");
  const data = select("rank-data"),
    size = select("rank-size");
  const need = select("gap-min");
  function render(update: boolean) {
    element("rank-inputs").hidden = view !== 0;
    element("time-inputs").hidden = view !== 1;
    element("gap-inputs").hidden = view !== 2;
    if (view === 2) {
      showGaps(mask, +need.value + 1, (i) => {
        mask ^= 1 << i;
        render(true);
      });
      if (update) saveOptions({ view, mask, need: need.value });
    } else if (view === 1) {
      showTimings(+data.value, +size.value);
      if (update) saveOptions({ view, data: data.value, size: size.value });
    } else {
      showWindow(+step.value, minima[+min.value]);
      if (update) saveOptions({ view, step: step.value, min: min.value });
    }
  }
  onPill("rank-mode", (value) => {
    view = value;
    render(true);
  });
  element("gap-reset").onclick = () => {
    mask = firstOnly;
    need.value = "1";
    render(true);
  };
  for (const control of [step, min, data, size, need]) control.onchange = () => render(true);
  render(false);
}
