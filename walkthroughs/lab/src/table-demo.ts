import { element, setCaption, stage } from "./controls.ts";
import { tablePlan } from "./table-plan.ts";

const size = 64;
// At 64 fields the tightest height bound forces equal halves. Without
// a binding cap the smallest table always peels off the first field.
const halves = tablePlan(size, 6);
const suffix = tablePlan(size, size - 1);

function plot(depths: number[], field: number) {
  const points = depths.map((steps, i) => `${5 + 4 * i},${68 - steps}`);
  const x = 5 + 4 * (field - 1);
  const y = 68 - depths[field - 1];
  return `<svg viewBox="0 0 262 73" aria-hidden="true">
    <path class="table-baseline" d="M5 68 H257 M${x} 5V68"/>
    <path class="table-area" d="M5 68 L${points.join(" ")} L257 68 Z"/>
    <polyline points="${points.join(" ")}" fill="none" stroke="currentColor" stroke-width="3"/>
    <circle cx="${x}" cy="${y}" r="4.5" fill="currentColor"/>
  </svg>`;
}

export function drawTable(
  field: number,
  cap: number,
  change: (nextField: number, nextCap: number) => void,
) {
  stage.innerHTML = `<div class="table-demo">
    <div class="table-controls">
      <label for="table-field">Only field present <b id="field-number"></b></label>
      <label for="table-cap">Step limit <b id="cap-number"></b></label>
      <input type="range" id="table-field" aria-label="Only field present" min="1" max="64" value="${field}">
      <input type="range" id="table-cap" aria-label="Step limit" min="6" max="63" value="${cap}">
    </div>
    <table aria-label="Cost of grouping 64 fields">
      <thead><tr>
        <th scope="col">Grouping</th>
        <th scope="col">Steps<br>for <span id="table-number"></span></th>
        <th scope="col">Worst<br>case</th>
        <th scope="col">Mask<br>slots</th>
        <th scope="col">Table<br>entries</th>
      </tr></thead>
      <tbody id="table-rows"></tbody>
    </table>
    <p>Each line shows the steps for fields 1 through 64. The dot marks the selected field.</p>
  </div>`;

  const slider = element<HTMLInputElement>("table-field");
  const limit = element<HTMLInputElement>("table-cap");

  function render() {
    slider.defaultValue = String(field);
    limit.defaultValue = String(cap);
    const plan = tablePlan(size, cap);
    function row(label: string, data: typeof plan) {
      const { depths, entries, masks } = data;
      return `<tr><th scope="row"><div>${label}${plot(depths, field)}</div></th>
        <td>${depths[field - 1]}</td><td>${Math.max(...depths)}</td>
        <td>${masks.toLocaleString("en-US")}</td><td>${entries.toLocaleString("en-US")}</td></tr>`;
    }
    element("field-number").textContent = String(field);
    element("cap-number").textContent = String(cap);
    element("table-number").textContent = "#" + field;
    element("table-rows").innerHTML =
      row("Suffix", suffix) + row("Halves", halves) + row("Cap " + cap, plan);
    const difference = (halves.entries - plan.entries).toLocaleString("en-US");
    setCaption(
      `Limit of ${cap} steps`,
      cap === 6
        ? "Six is the minimum. Splitting every group in half is the only way to fit 64 fields in six levels."
        : cap === 63
          ? "The limit now permits the suffix method. It needs the fewest table entries and the most slots."
          : `The smallest table under this limit uses ${difference} fewer entries than equal halves. Select another field to compare the number of steps.`,
    );
  }
  slider.oninput = limit.oninput = () => {
    field = slider.valueAsNumber;
    cap = limit.valueAsNumber;
    render();
    change(field, cap);
  };
  render();
}
