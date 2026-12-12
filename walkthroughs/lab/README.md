# Nine engineering walkthroughs

Change an input and inspect the result. The viewer is a single offline HTML file built from TypeScript. Each chapter links to the implementation, the upstream discussion and the tests.

## A short tour

1. **Turf** opens with a gap between two endpoints. Select **Concave**, change the starting corner and reverse the path. The original gap moves. The patched outline stays closed.
2. **SQLFluff** opens with an `ALTER DATABASE` statement that became two commands without a parse error. Compare the actual statement text with PostgreSQL, then try **Quoted semicolon**. A command inside a quoted string is data.
3. **math.js** shows three strings that each precede the next. Choose **Illustrative ties** to see why looking only for a strict cycle misses some errors. Edit any of the three signs to run the [order checker](../natural-order/audit.md) in the page.
4. **MapLibre** shows a sidebar opening during a map flight. Move the sidebar to the other edge and watch the destination land on the opposite side of the center line.

**Print brief** produces a one-page summary with links. The badges describe the linked evidence at the time of the build. Follow the discussion links for current review status.

## Build and run

Use Node.js 24.12 or newer. From this directory run

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run check:format
```

Open `dist/index.html` in a browser. The build embeds the CSS, script and data with a content policy that allows the two bundles by hash. Opening or interacting with the file needs no server, account, network connection or native device. Following the GitHub links does require a connection.

The URL fragment stores the selected case and controls. Append any of these to the file URL, or transfer just the fragment to another copy of the same build.

| Fragment | What to inspect |
| --- | --- |
| `#turf?shape=1&corner=5&reverse=1` | An offset at the last corner of a reversed concave outline |
| `#sql?case=7` | Two real commands and a semicolon inside a string |
| `#leaflet?protocol=1&crs=0` | Switch among three coordinate systems with the same corners |
| `#flight?width=-80&ms=20` | An 80 px sidebar opens on the right, 20 ms into a 100 ms map flight |
| `#beets?steps=ml` | A track moved to album B, then reloaded with stale metadata |
| `#ajv?mask=9` | A schema that validates a cat's name but accepts a number for a fish |
| `#math?method=2` | Two ties that contradict the third comparison |
| `#mido?marker=0&event=4` | A closed input with two readers waiting |
| `#poly?polygon=0&precision=2` | A provably optimal circle found after two probes |

## What runs in the browser

- The [comparator](src/comparison.ts) runs the same TypeScript verifier as the [exhaustive tests](../natural-order/audit.test.ts). The natural sort preset uses signs measured with math.js 15.3.0. Edited signs and the tie example are experiments.
- The [Leaflet panel](src/geometry.ts) reads [bounding boxes](data/wms.json) from the merged commit and its parent. It draws the regions a server would return. [Replay the two revisions](../leaflet-wms.md) to check the values and the `SRS` and `CRS` parameters after each protocol switch.
- The [Mido stepper](src/state.ts) illustrates one possible thread schedule. The independent [queue program](../rtmidi_close.py) exercises the real library.
- The [flight replay](test/flight.mjs) runs 210 flights in Chrome through MapLibre’s public API. The viewer reads the [measured values](data/flights.json) and draws the destination and the center of the visible viewport. [Reproduce the measurements](../flight-padding.md).
- The other panels read recorded outputs from pinned versions. The [JavaScript replay](test/replay.mjs) checks math.js, Ajv, Turf and Polylabel. The [Python replay](test/replay.py) checks the SQLFluff trees, PostgreSQL statement spans and [beets album lookups](../album-cache.md). The beets table includes the initial read plus all 1,010 distinct operation sequences. A later exception can follow an earlier stale read, so the table preserves results beyond the first failure.

## Verify the display and the data

The [browser test](test/browser.mjs) opens the built file offline, checks for unexpected network requests and script errors, verifies all nine chapters at five widths, checks the map markers for all 70 sidebar settings and reloads edited states. It constructs all consistent three-value orders independently by assigning integer ranks, then checks all 27 choices of signs against that set. To run it with an installed Chrome, use `npm run test:browser`. Set `CHROME_PATH` to the executable if Chrome is outside the usual location.

The [data tests](test/evidence.test.mjs) include independent checks of the shape coordinates, inheritance of schema rules and album transitions. To compare saved results with the libraries themselves, follow the [replay workflow](https://github.com/kfir-contributes/kfir-contributes/blob/ci/replay-public-walkthroughs/.github/workflows/replay-walkthroughs.yml) for the exact revisions and build commands. For example, after installing the sibling [math.js](../natural-order/README.md) and [Ajv](../tagged-schema/README.md) examples with `npm ci --ignore-scripts`, run

```sh
node test/replay.mjs libraries
```

The standalone file contains only the viewer and its data. The Python and JavaScript replays run separately in the test environment.
