import queries from "../data/settings.json";
import ajvCases from "../data/schemas.json";
import { bar, stage, setCaption, choice, pills, onPill, element, select } from "./controls.ts";
import { initial, saveOptions } from "./route.ts";

export function sql(params: URLSearchParams) {
  bar.innerHTML = choice(
    "command",
    "Case",
    queries.map(({ label }) => label),
    initial(params, "case", queries.length, 3),
  );
  const input = select("command");

  function render() {
    const { sql, results, hint, postgres } = queries[Number(input.value)];
    const query = document.createElement("div");
    query.className = "query code";
    query.textContent = sql;
    const rows = document.createElement("div");
    rows.className = "flow sql-results";

    // Display each parser's actual spans, including any partial statement
    // before a syntax error. Separators inside quotes belong to the span.
    function addRow(label: string, parts: string[], rejected: boolean, types: string[] = []) {
      const matches = rejected
        ? postgres === null
        : postgres?.length === parts.length && parts.every((text, i) => text === postgres[i]);
      const row = document.createElement("div");
      row.className = "flowrow";
      row.innerHTML = `<b>${label}</b><div class="parts"></div>`;
      const output = row.querySelector(".parts")!;
      for (const [i, text] of parts.entries()) {
        const part = document.createElement("span");
        part.className = "part";
        part.textContent = text;
        if (types[i]) part.title = types[i];
        output.append(part);
      }
      const flag = document.createElement("span");
      flag.className = "flag " + (matches ? "pass" : "warn");
      flag.textContent = rejected
        ? "Parse error"
        : parts.length + (parts.length === 1 ? " statement" : " statements");
      output.append(flag);
      rows.append(row);
    }
    results.forEach(({ statements, types, errors }, i) =>
      addRow(i === 0 ? "Original" : "Patch", statements, errors.length > 0, types),
    );
    addRow("PostgreSQL", postgres ?? [], postgres === null);
    stage.replaceChildren(query, rows);
    setCaption("Parsed statements", hint);
  }
  input.onchange = () => {
    saveOptions({ case: input.value });
    render();
  };
  render();
}

export function ajv(params: URLSearchParams) {
  bar.innerHTML = pills(
    "preset",
    "Rule placement",
    ["Parent only", "Branches", "One missing", "Clear"],
    2,
  );
  function branchRow(level: string, index: number) {
    const box = (bit: number, label: string) =>
      `<td><label><input type="checkbox" data-bit="${bit}" aria-label="${level} ${label} name"></label></td>`;
    return `<tr><th scope="row">${level}</th>
      ${box(index * 2, "requires")}
      ${box(index * 2 + 1, "validates")}
    </tr>`;
  }
  stage.innerHTML = `
    <div class="matrix-area">
      <table>
        <caption>Rules for name</caption>
        <thead><tr><th>Level</th><th>Require</th><th>Check type</th></tr></thead>
        <tbody>${["Parent", "Cat", "Fish"].map(branchRow).join("")}</tbody>
      </table>
      <section>
        <table>
          <caption>Invalid inputs</caption>
          <thead><tr><th>Branch</th><th>No name</th><th>Name 42</th></tr></thead>
          <tbody id="outcomes"></tbody>
        </table>
        <p id="diagnostics"></p>
      </section>
    </div>`;
  const boxes = Array.from(stage.querySelectorAll("input"));
  const presets = [3, 60, 28, 0];
  function render(write = true) {
    const mask = boxes.reduce((m, c) => m + (c.checked ? 1 << Number(c.dataset.bit) : 0), 0);
    if (write) saveOptions({ mask });
    const list = ajvCases[mask];
    for (const b of element("preset").children)
      b.setAttribute(
        "aria-pressed",
        String(presets[Number(b.getAttribute("data-index"))] === mask),
      );
    function outcomes(label: string) {
      const tag = label.toLowerCase();
      const cells = ["required", "properties"].map((rule) => {
        const accepted = list.includes(`${tag}: missing from ${rule}: name`);
        return accepted
          ? '<td><span class="flag warn">Accepted</span></td>'
          : '<td><span class="flag pass">Rejected</span></td>';
      });
      return `<tr><th scope="row">${label}</th>${cells.join("")}</tr>`;
    }
    element("outcomes").innerHTML = outcomes("Cat") + outcomes("Fish");
    element("diagnostics").textContent = list.length
      ? list
          .map(
            (s) =>
              "The " +
              s
                .replace(": missing from required: name", " branch can omit name")
                .replace(": missing from properties: name", " branch allows a numeric name"),
          )
          .join(". ") + "."
      : "Both variants reject both invalid inputs.";
    setCaption(
      list.length
        ? list.length + " uncovered " + (list.length === 1 ? "rule" : "rules")
        : "Both branches covered",
      "Recorded Ajv outputs for all 64 switch settings.",
    );
  }
  function applyMask(mask: number, write = true) {
    boxes.forEach((b, n) => (b.checked = Boolean(mask & (1 << n))));
    render(write);
  }
  boxes.forEach((b) => (b.onchange = () => render()));
  onPill("preset", (i) => applyMask(presets[i]));
  applyMask(initial(params, "mask", 64, presets[2]), false);
}
