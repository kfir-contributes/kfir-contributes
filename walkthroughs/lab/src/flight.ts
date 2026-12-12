import data from "../data/flights.json";
import { bar, stage, setCaption, choice, select } from "./controls.ts";
import { viewport } from "./flight-plot.ts";
import { plot } from "./plot.ts";
import { saveOptions } from "./route.ts";

function panelName(width: number) {
  if (width === 0) return "Zero padding";
  return (width < 0 ? "Right" : "Left") + " · " + Math.abs(width) + " px";
}

function selectReading(values: number[], request: string | null, fallback: number) {
  const index = values.findIndex((value) => String(value) === request);
  return index < 0 ? values.indexOf(fallback) : index;
}

export function flight(params: URLSearchParams) {
  const { stopped, control, target } = data;
  bar.innerHTML =
    choice(
      "sidebar",
      "Sidebar",
      control.map((c) => panelName(c.width)),
      selectReading(
        control.map((c) => c.width),
        params.get("width"),
        80,
      ),
    ) +
    choice(
      "time",
      "Set at",
      stopped.map((f) => f.ms + " ms"),
      selectReading(
        stopped.map((f) => f.ms),
        params.get("ms"),
        50,
      ),
    );

  const sidebar = select("sidebar");
  const time = select("time");
  function render(update: boolean) {
    const { width, x, lng } = control[+sidebar.value];
    const frame = stopped[+time.value];
    const center = (512 + width) / 2;
    const miss = x - center;
    const label = (x: number, longitude: number) =>
      `Target x = ${x} <span>Map center ${longitude}° E</span>`;
    stage.innerHTML =
      `<div class="halt">
         <b>Original · stopped at ${frame.ms} ms</b>
         <span>${frame.lng.toFixed(4)}° E, ${frame.lat.toFixed(4)}° N · zoom ${frame.zoom.toFixed(2)}</span>
         <progress aria-label="Elapsed flight time in milliseconds" max="100" value="${frame.ms}"></progress>
       </div>` +
      '<div class="plots flight">' +
      plot(
        "Keep the old center",
        viewport(width, x),
        label(x, lng),
        miss ? "before" : "after",
      ) +
      plot("Patch", viewport(width, center), label(center, target.lng), "after") +
      "</div>";
    setCaption(
      miss
        ? Math.abs(miss) + " px " + (miss < 0 ? "left" : "right") + " of center"
        : "Both hit the center",
      "The dot marks the destination. The ring marks the center of the visible map.",
    );
    if (update) saveOptions({ width, ms: frame.ms });
  }
  sidebar.onchange = time.onchange = () => render(true);
  render(false);
}
