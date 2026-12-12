// Verify the diagram through MapLibre's public Map API, in an offline browser.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { build } from "esbuild";
import { chromium } from "playwright-core";

const original = "7f8c5489e12a60171e63d2b6e505aec03a39c355";
const patch = "1b3d7d13080b46d163b77d1c7bf8cd2bfdb46965";
const record = new URL("../data/flights.json", import.meta.url);
const root = resolve(process.argv[2] ?? "");
const git = (...args) =>
  execFileSync("git", ["-C", root, ...args], { encoding: "utf8" }).trimEnd();

assert.equal(git("rev-parse", "HEAD"), patch);
assert.equal(git("rev-parse", "HEAD^^"), original);
git("diff", "--quiet", patch, "--", "src", "package-lock.json");

// Overlay just the changed sources so that every run uses the same dependencies,
// generated files, worker and browser. The control makes one deliberate edit.
const files = git("diff", "--name-only", original, patch, "--", "src")
  .split("\n")
  .filter((file) => !file.endsWith(".test.ts"));
assert.deepEqual(files, [
  "src/ui/camera.ts",
  "src/ui/camera_movement_scheduler.ts",
  "src/ui/map.ts",
]);
const old = new Map(
  files.map((file) => [resolve(root, file), git("show", original + ":" + file)]),
);
const control = new Map(old);
const camera = resolve(root, files[0]);
const jump = "this.jumpTo({padding}, eventData);";
assert.equal(old.get(camera).split(jump).length, 2);
control.set(
  camera,
  old.get(camera).replace(
    jump,
    `
  if (this.isMoving()) this.applyStateChange((view, ctx) => setPadding(view, ctx, padding));
  else ${jump}`,
  ),
);

async function bundle(entry, overlay = new Map()) {
  const result = await build({
    absWorkingDir: root,
    entryPoints: [entry],
    write: false,
    bundle: true,
    format: "esm",
    platform: "browser",
    minify: true,
    plugins: [
      {
        name: "camera-revision",
        setup(builder) {
          builder.onLoad({ filter: /\.ts$/ }, ({ path }) => {
            if (overlay.has(path))
              return { contents: overlay.get(path), resolveDir: dirname(path), loader: "ts" };
          });
        },
      },
    ],
  });
  return result.outputFiles[0].text;
}

const times = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90];
const widths = [-160, -80, -40, 0, 40, 80, 160];
const worker = await bundle("src/source/worker.ts");

// This function runs in the browser. The frozen clock advances only when a
// frame is requested. No tile endpoint, account or API token is involved.
async function fly({ source, worker, times, widths }) {
  const url = (code) => URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
  const moduleURL = url(source);
  const workerURL = url(worker);
  const lib = await import(moduleURL);
  lib.setWorkerCount(1);
  lib.setWorkerUrl(workerURL);
  const map = new lib.Map({
    container: "map",
    style: { version: 8, sources: {}, layers: [{ id: "sky", type: "background" }] },
    interactive: false,
    attributionControl: false,
    fadeDuration: 0,
  });
  const target = [7, 47];
  const observations = [];
  const errors = [];
  map.on("error", (e) => errors.push(e.error.message));
  const position = () => [...map.getCenter().toArray(), map.getZoom()];
  async function frame(ms) {
    lib.setNow(ms);
    const rendered = map.once("render");
    map.triggerRepaint();
    await rendered;
  }
  try {
    await map.once("load");
    const events = [];
    for (const event of ["movestart", "moveend"]) map.on(event, () => events.push(event));
    for (const ms of times) {
      for (const width of widths) {
        lib.setNow(0);
        map.jumpTo({
          center: [0, 0],
          zoom: 0,
          padding: { top: 0, right: 0, bottom: 0, left: 0 },
        });
        events.length = 0;
        map.flyTo({ center: target, zoom: 4, duration: 100, essential: true });
        await frame(ms);
        const atChange = position();
        map.setPadding({ left: Math.max(0, width), right: Math.max(0, -width) });
        await frame(100);
        const pixel = map.project(target);
        observations.push({
          ms,
          width,
          atChange,
          end: position(),
          x: pixel.x,
          y: pixel.y,
          events: events.slice(),
          active: map.isMoving(),
          padding: map.getPadding(),
        });
      }
    }
    return { observations, errors };
  } finally {
    map.remove();
    lib.restoreNow();
    URL.revokeObjectURL(moduleURL);
    URL.revokeObjectURL(workerURL);
  }
}

async function measure(browser, overlay) {
  const source = await bundle("src/index.ts", overlay);
  const page = await browser.newPage({ offline: true, viewport: { width: 512, height: 512 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (req) => {
    if (/^https?:/.test(req.url())) errors.push(req.url());
  });
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  const timer = setTimeout(() => page.close().catch(() => {}), 60_000);
  try {
    await page.setContent(
      '<!doctype html><div id="map" style="position:relative;width:512px;height:512px"></div>',
    );
    const result = await page.evaluate(fly, { source, worker, times, widths });
    assert.deepEqual([...errors, ...result.errors], []);
    assert.equal(result.observations.length, times.length * widths.length);
    return result.observations;
  } finally {
    clearTimeout(timer);
    await page.close();
  }
}

function round(x) {
  assert.ok(Number.isFinite(x));
  // A 20-pixel shift here is exactly 0.87890625 degrees. Keep all eight decimals.
  const n = Number(x.toFixed(8));
  return n === 0 ? 0 : n;
}
const finish = [7, 47, 4];
const movement = ["movestart", "moveend"];
const frames = new Map();
const offsets = new Map();

function check(name, rows) {
  let accurate = 0;
  const seen = new Set();
  for (const { ms, width, atChange, end, x, y, events, active, padding } of rows) {
    const trace = name + " at " + ms + "ms, signed width " + width;
    assert.ok(times.includes(ms) && widths.includes(width), trace);
    assert.ok(!seen.has(trace), trace);
    seen.add(trace);
    const opening = atChange.map(round);
    if (!frames.has(ms)) frames.set(ms, opening);
    assert.deepEqual(opening, frames.get(ms), trace);
    assert.equal(active, false, trace);
    assert.deepEqual(
      padding,
      { top: 0, bottom: 0, left: Math.max(0, width), right: Math.max(0, -width) },
      trace,
    );
    const landed = end.map(round);
    const centerX = (512 + width) / 2;
    if (name === "original") {
      assert.deepEqual(events, [...movement, ...movement], trace);
      assert.deepEqual(landed, opening, trace);
    } else {
      assert.deepEqual(events, movement, trace);
      // A Mercator world is 512 * 2^zoom pixels wide. Positive padding
      // on the left moves the visible center to the right by half its width.
      const degrees = ((width / 2) * 360) / (512 * 2 ** 4);
      const shifted = name === "control";
      assert.deepEqual(landed, shifted ? [7 + degrees, 47, 4] : finish, trace);
      assert.equal(round(x), shifted ? 256 : centerX, trace);
      assert.equal(round(y), 256, trace);
      if (shifted) offsets.set(width, { width, lng: landed[0], x: round(x) });
    }
    if (landed.every((n, i) => n === finish[i]) && round(x) === centerX && round(y) === 256) {
      accurate++;
    }
  }
  console.log(
    name,
    accurate + "/" + rows.length,
    "flights reached the requested view and pixel",
  );
  assert.equal(accurate, { original: 0, control: times.length, patch: rows.length }[name]);
}

const browser = await chromium.launch({
  ...(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: "chrome" }),
  args: ["--renderer-process-limit=1"],
  chromiumSandbox: true,
});
try {
  console.log("Chrome", browser.version());
  for (const [name, revisions] of [
    ["original", old],
    ["control", control],
    ["patch", undefined],
  ]) {
    check(name, await measure(browser, revisions));
  }
} finally {
  await browser.close();
}

// The interrupted endpoint depends only on time. The cached-center error
// depends only on width. Check every pair before storing the two short lists.
const data = {
  stopped: Array.from(frames, ([ms, [lng, lat, zoom]]) => ({ ms, lng, lat, zoom })),
  control: [...offsets.values()],
  target: { lng: finish[0], lat: finish[1], zoom: finish[2] },
};
if (process.argv[3] === "--write") {
  await writeFile(record, JSON.stringify(data, null, 2) + "\n");
} else {
  assert.deepEqual(data, JSON.parse(await readFile(record, "utf8")));
}
