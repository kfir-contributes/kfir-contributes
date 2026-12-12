# Why a map flight can finish 40 pixels off target

**Tested TypeScript patch on a fork** · [MapLibre GL JS #6765](https://github.com/maplibre/maplibre-gl-js/issues/6765) · [Changes and regression tests](https://github.com/kfir-contributes/maplibre-gl-js/compare/7f8c5489e12a60171e63d2b6e505aec03a39c355...1b3d7d13080b46d163b77d1c7bf8cd2bfdb46965) · [Project test run](https://github.com/kfir-contributes/maplibre-gl-js/actions/runs/49011197271)

Imagine selecting a destination and opening a sidebar halfway through the flight. The map can stop short. Keeping the flight alive fixes that symptom and exposes a second one. The animation can arrive at the right zoom level with the destination still in the wrong place.

![The target stays 40 pixels left of the visible center in the control. The patch places the target in the center ring.](flight.svg)

## Two failures from one call

A 512 × 512 Mercator map starts at longitude 0°, latitude 0° and zoom 0. It has 100 ms to reach [7°, 47°] at zoom 4. After 50 ms an 80 px panel opens on the left. The [browser replay](lab/test/flight.mjs) freezes the clock and waits for a render at each chosen time.

| Version | Final map center (longitude, latitude) | Zoom | Movement ends |
| --- | --- | ---: | ---: |
| Original | 6.947332°, 46.725393° | 3.1856 | 2 |
| Control that keeps the flight running | 8.7578125°, 47° | 4 | 1 |
| Patch | 7°, 47° | 4 | 1 |

In the [original camera](https://github.com/maplibre/maplibre-gl-js/blob/7f8c5489e12a60171e63d2b6e505aec03a39c355/src/ui/camera.ts#L614-L617), `setPadding` calls `jumpTo`. That [interrupts the scheduled movement](https://github.com/maplibre/maplibre-gl-js/blob/7f8c5489e12a60171e63d2b6e505aec03a39c355/src/ui/camera.ts#L780-L783) and starts a second movement for the padding. The first row shows the position at the instant of interruption.

The control replaces only that jump during an animation. The flight finishes, but it still targets pixel 256, the center saved when the map was unobstructed. The visible interval now runs from 80 to 512. Its midpoint is 296.

At zoom 4 the world spans `512 × 2⁴ = 8,192` pixels. Moving 40 pixels east changes the center longitude by `40 × 360° / 8,192 = 1.7578125°`. Adding that to 7° predicts the control's exact longitude. The [recorded readings](lab/data/flights.json) also show the error reversing when the panel opens on the right.

## What the patch keeps stable

- **The flight.** The current animation handles the padding change and delivers a `move` event through its event queue. Explicit `stop()` and `jumpTo()` still interrupt it.
- **The destination.** A flight uses the screen center for its current padding. A zoom around a particular geographic point keeps that point on its original pixel.
- **Other edges.** An update to the left padding leaves a simultaneous animation of the top edge intact. Each segment owns its overrides, so a later movement can change the same edge.

The [four regressions](https://github.com/kfir-contributes/maplibre-gl-js/actions/runs/49011197271/job/150750652542) failed on the original implementation. One changes padding from inside a movement listener and stops the flight. Another checks the point under the cursor both immediately after the sidebar opens and at the end of the zoom. The [Windows run](https://github.com/kfir-contributes/maplibre-gl-js/actions/runs/49011197271/job/150752586105) repeated all 341 camera and scheduler tests.

## Check the measurements

The [replay](lab/test/flight.mjs) loads the real public `Map` API in offline Chrome. The map has a background layer and no network tiles. It checks ten opening times from 0 to 90 ms and seven widths, including zero and both sides. A flight has to reach the requested coordinates, zoom and pixel. The test also verifies event order and the final padding.

| Flights reaching the requested view | Original | Control | Patch |
| --- | ---: | ---: | ---: |
| No sidebar, still call `setPadding` | 0 / 10 | 10 / 10 | 10 / 10 |
| Left or right panel, 40, 80 or 160 px | 0 / 60 | 0 / 60 | 60 / 60 |

These 210 flights cover one flat Mercator view and a fixed flight duration. They make no timing or frame-rate claim. The [project suite](https://github.com/kfir-contributes/maplibre-gl-js/actions/runs/49011197271) separately passed 3,990 unit, 191 integration, 736 build and [1,858 rendering tests](https://github.com/kfir-contributes/maplibre-gl-js/actions/runs/49011197271/job/150750653024).

### Reproduce locally

Use Node.js 26, Git and Chrome. Start at the root of a clone named `kfir-contributes`. The commands fetch three commits from the fork and generate the source files needed for the browser bundle. No map service or credentials are required.

```sh
git clone --depth 3 --branch fix/keep-flight-on-padding-change https://github.com/kfir-contributes/maplibre-gl-js.git ../flight-map
cd ../flight-map
git rev-parse HEAD
# Expect 1b3d7d13080b46d163b77d1c7bf8cd2bfdb46965
npm ci --ignore-scripts --no-audit --no-fund
npm run generate-style-code
npm run generate-unicode-data
npm run generate-struct-arrays
npm run generate-shaders
cd ../kfir-contributes/walkthroughs/lab
npm ci --ignore-scripts --no-audit --no-fund
node test/flight.mjs ../../../flight-map
node test/flight-chart.mjs
```

Set `CHROME_PATH` if Chrome is installed outside the usual location. The comparison checks the revisions and exits on any disagreement. The [chart generator](lab/test/flight-chart.mjs) verifies the SVG against the recorded horizontal coordinates.
