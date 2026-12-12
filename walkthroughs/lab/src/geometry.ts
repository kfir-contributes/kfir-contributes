import geom from "../data/offsets.json";
import wms from "../data/wms.json";
import polygons from "../data/radii.json";
import { bar, stage, setCaption, choice, pills, onPill, element, select } from "./controls.ts";
import { good, bad, ink, blue, svg, grid, drawLine, dot, transform, plot } from "./plot.ts";
import { initial, saveOptions } from "./route.ts";
export function turf(params: URLSearchParams) {
  let shape = initial(params, "shape", geom.length);
  bar.innerHTML =
    pills("shape", "Outline", ["Rectangle", "Concave"], shape) +
    '<label class="select">Start <select id="corner"></select></label><label class="check"><input type="checkbox" id="reverse">Reverse path</label>';
  const corners = () => {
    select("corner").innerHTML = geom[shape]
      .map((_, i) => '<option value="' + i + '">Corner ' + (i + 1) + "</option>")
      .join("");
  };
  function render() {
    const d =
      geom[shape][+select("corner").value][+element<HTMLInputElement>("reverse").checked];
    const { xy } = transform([...d.input, ...d.after, ...d.before], 340, 220, 18);
    function chart(key: "before" | "after", color: string, title: string) {
      const pts = d[key].map(xy),
        a = d[key][0],
        b = d[key].at(-1);
      if (!a || !b) throw new Error("No offset coordinates");
      const gap = Math.hypot(a[0] - b[0], a[1] - b[1]);
      const img =
        grid(key) +
        drawLine(d.input.map(xy), "#73889c", 1.7, "#d7e4ed88", "6 4") +
        drawLine(pts, color, 3.4) +
        dot(pts[0], color, 6) +
        (gap ? dot(xy(b), color, 6) : "");
      const msg = gap ? "Gap of " + gap.toFixed(3) + "°" : "Endpoints meet";
      return plot(title, svg("0 0 340 220", msg, img), msg, key);
    }
    stage.innerHTML =
      '<div class="plots">' +
      chart("before", bad, "Original") +
      chart("after", good, "Patch") +
      "</div>";
    setCaption(
      "Offset " + (d.d > 0 ? "+" : "−") + "1°",
      "Dashed input. Dots mark the returned endpoints.",
    );
  }
  function update() {
    saveOptions({
      shape,
      corner: select("corner").value,
      reverse: Number(element<HTMLInputElement>("reverse").checked),
    });
    render();
  }
  onPill("shape", (i) => {
    shape = i;
    corners();
    update();
  });
  corners();
  select("corner").value = String(initial(params, "corner", geom[shape].length));
  element<HTMLInputElement>("reverse").checked = Boolean(initial(params, "reverse", 2));
  select("corner").onchange = update;
  element<HTMLInputElement>("reverse").onchange = update;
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
