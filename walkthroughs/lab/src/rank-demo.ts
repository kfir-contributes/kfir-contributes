import { bar, choice, onPill, pills, select, setCaption, stage, element } from "./controls.ts";
import { blockRanks, scanRank } from "./rank.ts";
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
  let view = initial(params, "view", 2);
  bar.innerHTML =
    pills("rank-mode", "Example", ["Slide window", "Linux timings"], view) +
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
    "</span>";
  const step = select("rank-step"),
    min = select("rank-min");
  const data = select("rank-data"),
    size = select("rank-size");
  function render(update: boolean) {
    element("rank-inputs").hidden = Boolean(view);
    element("time-inputs").hidden = !view;
    if (view) {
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
  for (const control of [step, min, data, size]) control.onchange = () => render(true);
  render(false);
}
