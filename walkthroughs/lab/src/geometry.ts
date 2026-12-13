import geom from "../data/offsets.json";
import step from "../data/open-offsets.json";
import splits from "../data/split-offsets.json";
import { copyStart, splitDisplacement, worstOffset } from "./offset.ts";
import type { Point } from "./plot.ts";
import wms from "../data/wms.json";
import polygons from "../data/radii.json";
import { bar, stage, setCaption, choice, pills, onPill, element, select } from "./controls.ts";
import { good, bad, ink, blue, svg, grid, drawLine, dot, transform, plot } from "./plot.ts";
import { initial, saveOptions } from "./route.ts";
export function turf(params: URLSearchParams) {
  const openShape = geom.length;
  const splitShape = openShape + 1;
  let shape = initial(params, "shape", splitShape + 1);
  bar.innerHTML =
    pills("shape", "Path", ["Rectangle", "Concave", "Open step", "Split side"], shape) +
    choice(
      "split",
      "Example",
      ["Tilted rectangle", "Triangle"],
      initial(params, "split", splits.length),
    ) +
    '<label id="start-label" class="select">Start <select id="corner"></select></label>' +
    '<label class="check"><input type="checkbox" id="reverse">Reverse path</label>' +
    '<label id="copy-label" class="check"><input type="checkbox" id="copy-point">Copy first point to last</label>';
  const corner = select("corner");
  const split = select("split");
  const reverse = element<HTMLInputElement>("reverse");
  const copy = element<HTMLInputElement>("copy-point");
  function chooseShape() {
    const canRotate = shape < openShape;
    split.labels[0].hidden = shape !== splitShape;
    element("start-label").hidden = !canRotate;
    element("copy-label").hidden = !canRotate;
    corner.innerHTML = (geom[shape] ?? [])
      .map((_, i) => '<option value="' + i + '">Corner ' + (i + 1) + "</option>")
      .join("");
    if (!canRotate) copy.checked = false;
  }
  function renderSplit() {
    const sample = splits[+split.value][Number(reverse.checked)];
    const { input, previous, revised, d } = sample;
    const { xy } = transform([...input, ...previous, ...revised], 340, 220, 19);
    function chart(output: Point[], title: string, key: string) {
      const { target, drift } = splitDisplacement(input, output[0], d);
      const moved = drift > 1e-9;
      const color = moved ? bad : good;
      const label = moved ? drift.toFixed(3) + "° along the side" : "0° along the side";
      let image =
        grid(key) +
        drawLine(input.map(xy), "#73889c", 1.7, "#d7e4ed88", "6 4") +
        drawLine(output.map(xy), color, 3.4);
      if (moved) {
        image += drawLine([xy(target), xy(output[0])], blue, 2.6, "none", "4 4");
        image += dot(xy(target), blue, 6);
      }
      image += dot(xy(output[0]), color, 6);
      return plot(
        title,
        svg("0 0 340 220", title + ". " + label, image),
        label,
        moved ? "before" : "after",
      );
    }
    stage.innerHTML =
      '<div class="plots split-plots">' +
      chart(previous, "First patch", "before") +
      chart(revised, "Revised", "after") +
      "</div>";
    const moved = splitDisplacement(input, previous[0], d).drift > 1e-9;
    setCaption(
      "Both offsets pass the 1° distance check",
      moved
        ? "The red dot slid along the side. Blue marks the expected split. Reverse the path to test it again."
        : "Reversing the triangle hides the error. Both points land on the expected split.",
    );
  }

  function render() {
    if (shape === splitShape) return renderSplit();
    const open = shape === openShape;
    const directions = open ? step : geom[shape][+corner.value];
    const d = directions[Number(reverse.checked)];
    const comparison = copy.checked ? copyStart(d.before) : d.before;
    const { xy } = transform([...d.input, ...d.after, ...d.before], 340, 220, 18);

    function chart(points: Point[], title: string, key: string) {
      const { error, vertex } = worstOffset(d.input, points, d.d);
      const a = points[0];
      const b = points[points.length - 1];
      const gap = open ? 0 : Math.hypot(a[0] - b[0], a[1] - b[1]);
      const ok = !gap && !error;
      const color = ok ? good : bad;
      const label = gap
        ? "Gap of " + gap.toFixed(3) + "°"
        : error
          ? (open ? "Join" : "Closed") + " · " + error + "° off"
          : open
            ? "Correct offsets"
            : "Endpoints meet";
      let image =
        grid(key) +
        drawLine(d.input.map(xy), "#73889c", 1.7, open ? "none" : "#d7e4ed88", "6 4") +
        drawLine(points.map(xy), color, 3.4);
      if (error && !gap) {
        const wrong = xy(points[vertex]);
        const target = xy(d.after[vertex]);
        image +=
          drawLine([wrong, target], blue, 2, "none", "3 3") +
          dot(target, blue, 5) +
          dot(wrong, color, 6);
      } else if (open) {
        image += dot(xy(points[1]), color, 5) + dot(xy(points[2]), color, 5);
      } else {
        image += dot(xy(a), color, 6) + (gap ? dot(xy(b), color, 6) : "");
      }
      return plot(
        title,
        svg("0 0 340 220", title + ". " + label, image),
        label,
        ok ? "after" : "before",
      );
    }

    stage.innerHTML =
      '<div class="plots">' +
      chart(comparison, copy.checked ? "Copy shortcut" : "Original", "before") +
      chart(d.after, "Patch", "after") +
      "</div>";
    let note = "Dashed input. Dots mark the returned endpoints.";
    if (copy.checked)
      note =
        "The gap disappears. The last edge misses its offset. Blue marks the correct join.";
    if (open)
      note = reverse.checked
        ? "Reversing the path and offset sign hides the original error. The revised line stays the same."
        : "The first join erased the direction of the short edge. Blue marks the next join.";
    setCaption("Offset " + (d.d > 0 ? "+" : "−") + "1°", note);
  }
  function update() {
    saveOptions({
      shape,
      ...(shape < openShape ? { corner: corner.value } : {}),
      ...(shape === splitShape ? { split: split.value } : {}),
      reverse: Number(reverse.checked),
      ...(copy.checked ? { copy: 1 } : {}),
    });
    render();
  }
  onPill("shape", (i) => {
    shape = i;
    chooseShape();
    update();
  });
  chooseShape();
  if (shape < openShape) {
    corner.value = String(initial(params, "corner", geom[shape].length));
    copy.checked = Boolean(initial(params, "copy", 2));
  }
  reverse.checked = Boolean(initial(params, "reverse", 2));
  split.onchange = corner.onchange = reverse.onchange = copy.onchange = update;
  render();
}

export function leaflet(params: URLSearchParams) {
  let protocol = initial(params, "protocol", 2, 1);
  bar.innerHTML =
    pills("protocol", "Protocol", ["WMS 1.1.1", "WMS 1.3.0"], protocol) +
    choice(
      "crs",
      "System",
      ["Custom · north first", "Custom · east first", "Built-in · EPSG:4326"],
      initial(params, "crs", wms.length),
    );
  const crs = select("crs");
  function render() {
    const row = wms[Number(crs.value)];
    const northFirst = protocol === 1 && row.code !== "TEST:EN";
    const intended = [10, 15, 25, 35];
    const swapAxes = ([x, y, maxX, maxY]: number[]) => [y, x, maxY, maxX];
    const panel = (fixed: boolean) => {
      // Read the real request first, then interpret it the way the server would.
      const req = row[fixed ? "merged" : "original"][protocol].split(",").map(Number);
      const region = northFirst ? swapAxes(req) : req;
      const matches = region.every((value, i) => value === intended[i]);
      const xy = ([x, y]: number[]) => [70 + x * 5, 198 - y * 5];
      const rect = ([x, y, X, Y]: number[]) =>
        [
          [x, y],
          [x, Y],
          [X, Y],
          [X, y],
          [x, y],
        ].map(xy);
      const color = matches ? good : bad;
      const img =
        grid("leaf" + fixed) +
        drawLine(rect(intended), blue, 2.4, "#1b4cb019", "5 4") +
        drawLine(rect(region), color, 2.8, color + "29") +
        '<path d="M66 10V201H285" fill="none" stroke="' +
        ink +
        '"/><g fill="' +
        ink +
        '" font-size="14"><text x="12" y="25">North</text><text x="289" y="206">East</text></g>';
      return plot(
        fixed ? "Merged" : "Original",
        svg(
          "0 0 340 220",
          matches ? "Requested region matches intended region" : "Requested area is shifted",
          img,
        ),
        req.join(", "),
        matches ? "after" : "before",
      );
    };
    stage.innerHTML = '<div class="plots">' + panel(false) + panel(true) + "</div>";
    setCaption(
      (protocol ? "CRS=" : "SRS=") + row.code,
      northFirst
        ? "Northing first. Dashed blue shows the intended tile."
        : "Easting first. Both requests match.",
    );
  }
  function update() {
    saveOptions({ protocol, crs: crs.value });
    render();
  }
  crs.onchange = update;
  onPill("protocol", (value) => {
    protocol = value;
    update();
  });
  render();
}

export function poly(params: URLSearchParams) {
  bar.innerHTML =
    choice(
      "polygon",
      "Shape",
      ["Rectangle", "Triangle", "Square with a hole", "Tilted rectangle"],
      initial(params, "polygon", 4),
    ) +
    choice(
      "precision",
      "Precision",
      ["0.1", "0.01", "0.001"],
      initial(params, "precision", 3, 2),
    );
  function render() {
    const d = polygons[+select("polygon").value * 3 + +select("precision").value];
    const { k, xy, x0, x1, y0, y1 } = transform(d.rings[0], 450, 245, 18);
    let image =
      grid("radius") +
      drawLine(
        [
          [x0, y0],
          [x0, y1],
          [x1, y1],
          [x1, y0],
          [x0, y0],
        ].map(xy),
        "#7d91a5",
        1.8,
        "none",
        "5 5",
      );
    const outline = d.rings
      .map(
        (r) =>
          "M" +
          r
            .map(xy)
            .map((p) => p.join(","))
            .join("L") +
          "Z",
      )
      .join("");
    image +=
      '<path d="' +
      outline +
      '" fill="#dfeaf7" stroke="#34557a" stroke-width="2" fill-rule="evenodd"/>';
    const [x, y] = xy(d.point);
    image +=
      '<circle cx="' +
      x +
      '" cy="' +
      y +
      '" r="' +
      k * d.radius +
      '" fill="#99e0ca" stroke="' +
      good +
      '" stroke-width="2"/>' +
      dot([x, y], good, 4);
    const probes = (title: string, count: number, cls = "") => `
      <div>
        <span>${title} probes</span>
        <b class="big num ${cls}">${count.toLocaleString("en-US")}</b>
      </div>`;
    stage.innerHTML = `<div class="measure">
      ${svg("0 0 450 245", d.shape + " with a circle at the returned point", image)}
      <section>
        ${probes("Original", d.before)}
        ${probes("Revised", d.after, d.before === d.after ? "" : "after")}
      </section>
    </div>`;
    const radius = +d.radius.toFixed(5),
      limit = Math.min(x1 - x0, y1 - y0) / 2;
    setCaption(
      d.before === d.after ? "The ordinary search runs" : "The first two probes suffice",
      "Returned radius " + radius + " / upper bound " + limit,
    );
  }
  function update() {
    saveOptions({ polygon: select("polygon").value, precision: select("precision").value });
    render();
  }
  select("polygon").onchange = update;
  select("precision").onchange = update;
  render();
}
