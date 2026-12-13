# Eleven engineering walkthroughs

Change an input and inspect the result. The viewer is a single offline HTML file built from TypeScript. Each chapter links to the implementation, the upstream discussion and the tests.

## A short tour

1. **Turf** opens with a gap. Select **Copy first point to last**. Both ends now meet, yet one edge misses its target. Choose **Open step** and reverse the path to expose an error that depends on the order of the joins. Then try **Split side**. Both outlines close at the correct offset. The first patch can still move a point along that side.
2. **SQLFluff** opens with an `ALTER DATABASE` statement that became two commands without a parse error. Compare the actual statement text with PostgreSQL, then try **Quoted semicolon**. A command inside a quoted string is data.
3. **math.js** shows three strings that each precede the next. Choose **Illustrative ties** to see why looking only for a strict cycle misses some errors. Edit any of the three signs to run the [order checker](../natural-order/audit.md) in the page. Choose **Mixed types** to try a cycle that survives a change to the text comparator.
4. **MapLibre** shows a sidebar opening during a map flight. Move the sidebar to the other edge and watch the destination land on the opposite side of the center line.
5. **Bottleneck** counts the values below the newest entry. Change the step and minimum to test a tie or a missing entry. Under **Missing data**, remove the first value to make an entire block skippable. Switch to **Linux timings** to see the cost at different window sizes. Under **Float32**, compare the same window before and after appending 125 readings. In **Gap spacing**, change the interval between missing readings to see which blocks can skip sorting.
6. **Lark** starts with 256 ways to read eight letters. Switch from **Empty steps** to **Two rules**. The same number now represents 256 real choices. Press a letter to take a different path to the same tree. Open **Tokens** and switch the declaration order. Only the earlier patch changes its answer. In **Groups**, reverse `ab` and try to keep the letters together. A group must run in alphabetical order, so `ba` forces a break. Switch to **Fields**, set the width to 8, then 9. The number of possible inputs doubles while the fork generates fewer rules. In **Tables**, move the field from 64 to 1. The suffix method goes from the longest path to the shortest.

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
| `#turf?copy=1` | A shortcut that closes the gap at the wrong corner |
| `#turf?shape=2&reverse=0` | An open line with a one-unit middle segment |
| `#turf?shape=3&split=0&reverse=0` | The first patch moves a point 30.594° along a straight side. Reverse the path, then try **Triangle**. |
| `#lark?form=1&size=7&path=75` | The 76th of 256 paths through two named rules, with the same visible letters |
| `#lark?form=2&size=2&path=4` | Three letters, eight valid paths and sixteen results before the fix |
| `#lark?form=3&left=1&right=2&order=0` | Both rules read `ab`. The left one should keep `a`, the right one `b`. |
| `#lark?form=4&word=aabc&path=7` | Four letters with three optional breaks. The earlier patch returned six results where eight are valid. |
| `#lark?form=5&width=12&mask=2053` | In `ACL`, C starts at offset 1. Switch off A to see that position change. |
| `#lark?form=6&field=64&cap=8` | Three groupings all use 190 rules. The last field takes 63, 6 or 8 reductions. Change the step limit to trade more reductions for fewer table entries. |
| `#sql?case=7` | Two real commands and a semicolon inside a string |
| `#leaflet?protocol=1&crs=0` | Switch among three coordinate systems with the same corners |
| `#flight?width=-80&ms=20` | An 80 px sidebar opens on the right, 20 ms into a 100 ms map flight |
| `#beets?steps=ml` | A track moved to album B, then reloaded with stale metadata |
| `#ajv?mask=9` | A schema that validates a cat's name but accepts a number for a fish |
| `#math?method=2` | Two ties that contradict the third comparison |
| `#math?mixed=1&method=1` | Type names keep the Boolean between two numeric types. Select **Group numbers** to see which pair changes. |
| `#mido?marker=0&event=4` | A closed input with two readers waiting |
| `#mido?mode=1&revision=1&stop=1` | Closing on the second note sends the private marker to the callback in the first patch. Choose **Revised** to keep notes 3 and 4 available. |
| `#mido?mode=2&pause=1&driver=2` | The driver returns while note 94 is being queued. Change **Pause at** to **Decoding** to see when it is too late to deliver the note. |
| `#poly?polygon=0&precision=2` | A provably optimal circle found after two probes |
| `#ranks?view=0&step=8&min=2` | The first result after a block changes, with three values carried over |
| `#ranks?view=1&data=0&size=5` | Recorded timings for a 4,096-value window on random input |
| `#ranks?view=2&mask=137&need=1` | Only the first new position can be ranked. Click position 1 to remove the observation that makes this possible. |
| `#ranks?view=3&sample=2&result=0` | The first window contains only zeroes. More data changed its earlier rank until the counters were fixed. |
| `#ranks?view=4&spacing=1` | A gap every 4,097 readings leaves seven full windows. Choose 4,128 and then 4,129 to cross the limit for a direct scan. |

## What runs in the browser

- The [Turf view](src/geometry.ts) compares 20 closed outlines and two open paths from the original and revised builds. The copy shortcut is an experiment. The [distance check](src/offset.ts) projects each endpoint displacement onto the matching source edge’s right normal. [Repeat the grid experiment](../closed-line-offsets.md) for 8,640 cases.
- The [Lark model](src/derivations.ts) follows individual choices between two rules and displays [48 saved counts](data/parse-counts.json) from the Python parser. [Route tests](test/derivations.test.mjs) independently enumerate the 1,028 selectable paths. The [96 token trees](data/token-trees.json) show the original, an intermediate patch and the revised cache key across 32 settings. Each tree was checked with three Earley lexers.
- **Groups** uses [recorded counts](data/group-counts.json) from the [earlier and revised parsers](test/group-counts.py). The TypeScript model makes a cut mandatory whenever the next letter goes backwards. A separate test tries every possible first group, recursively enumerates the remaining choices and compares all 2,161 groupings for 363 words. The [walkthrough](../repeated-optionals.md) shows how to replay the results.
- **Fields** models the [ordered grammar from Lark #190](../optional-fields.md). For widths one through twelve the [Python replay](test/fields.py) compares [recorded rule counts and digests](data/optional-fields.json) with both Earley and LALR. A [second implementation](src/fields.ts) reads each input in order. The [tests](test/fields.test.mjs) expand the suffixes independently and check all 8,190 selections, 45,057 field spans and 364 duplicate or reversed pairs. The browser runs the TypeScript model offline.
- **Tables** compares three groupings of 64 optional terminals. The [TypeScript search](src/table-plan.ts) counts parser state entries. An [independent Python implementation](../field-shapes/shapes.py) counts right turns. Their [tests](test/table-plan.test.mjs) match on 1,758 plans and 77,673 positions. The [experiment](../field-shapes/README.md) shows why the smaller grammar can lose when a caller reuses a parser many times.
- The [rolling-rank model](src/rank.ts) evaluates a scan and a frequency tree in the browser. It uses a four-value window to make each step visible. The native implementation uses this approach for large windows. The [rank tests](test/rank.test.mjs) check the last qualifying position against direct window counts for 536,034 combinations of missing values, widths, minimum counts and overlaps. [Saved timings](data/rank-times.json) come from the paired Linux run described in the [walkthrough](../moving-ranks.md). The viewer never times JavaScript to estimate C performance.
- **Gap spacing** combines [native measurements](data/rank-sparse.json) with a count of complete periods and the remaining readings. The model checks the 12 displayed cases against native results and 15,120 smaller cases against a direct count. The [replay](test/sparse.py) verifies all 254 rows of the [timing comparison](data/rank-sparse.csv). See [seven windows and seven sorts](../moving-ranks.md#seven-windows-and-seven-sorts) for the commands and tradeoffs.
- **Float32** shows the [recorded outputs](data/rank-precision.json) for three inputs. The [rank tests](test/rank.test.mjs) compare the compressed inputs with 2,592 sorted windows and reproduce the earlier rounding errors. The [replay](test/precision.py) checks all 36 entries against the [native comparison](../moving-ranks.md#can-later-values-change-an-earlier-rank).
- The [comparator](src/comparison.ts) runs the same TypeScript verifier as the [exhaustive tests](../natural-order/audit.test.ts). The natural sort preset uses signs measured with math.js 15.3.0. The [mixed comparison](../natural-order/mixed.md) replays the same signs on `3n`, `false` and `1`. It then uses [two small functions](../natural-order/mixed.ts) to compare type names or group numbers. A dependency substitution in the [Node experiment](../natural-order/dispatch.ts) checks the lexical case. Edited signs and the tie example are experiments.
- **Split side** shows four [recorded comparisons](data/split-offsets.json) from the first closed-line fix and the revision for shallow turns. [Projecting the displacement along the edge](src/offset.ts) reveals changes that a perpendicular test cannot see. The [replay](../check-straight-offsets.mjs) inserts points on 131,250 sides and checks a further 20,160 angles. [Rebuild the three modules](../closed-line-offsets.md#reproduce-the-diagram-from-both-builds).
- The [Leaflet panel](src/geometry.ts) reads [bounding boxes](data/wms.json) from the merged commit and its parent. It draws the regions a server would return. [Replay the two revisions](../leaflet-wms.md) to check the values and the `SRS` and `CRS` parameters after each protocol switch.
- The [Mido stepper](src/state.ts) illustrates one possible thread schedule. The callback view uses [recorded traces](data/midi-callbacks.json). The [queue program](../rtmidi_close.py) replays both scenarios with Mido and a simulated device. **Final note** compares six [pairs of traces](data/midi-handoff.json) from the [shutdown experiment](../rtmidi_handoff.py). [Run the four revisions](../rtmidi-close.md#try-two-readers).
- The [flight replay](test/flight.mjs) runs 210 flights in Chrome through MapLibre’s public API. The viewer reads the [measured values](data/flights.json) and draws the destination and the center of the visible viewport. [Reproduce the measurements](../flight-padding.md).
- The other panels read recorded outputs from pinned versions. The [JavaScript replay](test/replay.mjs) checks math.js, Ajv, Turf and Polylabel. The [Python replay](test/replay.py) checks the SQLFluff trees, PostgreSQL statement spans and [beets album lookups](../album-cache.md). The beets table includes the initial read plus all 1,010 distinct operation sequences. A later exception can follow an earlier stale read, so the table preserves results beyond the first failure.

## Verify the display and the data

The [browser test](test/browser.mjs) opens the file offline and checks for unexpected network requests and script errors. It tests all eleven chapters at five widths and reloads edited states. It also checks the following examples.

- Map markers for all 70 sidebar settings.
- All 1,024 combinations of eight missing values and four minimum counts against a direct scan, plus 12 float32 comparisons and 12 gap intervals at five widths.
- All 32 token settings and three nested inputs at five widths. Keyboard controls preserve focus when changing a letter or moving between groupings.
- Every field width, including the change from eight to nine. Four selections are checked at each of five screen widths. A saved selection restores the input, rule counts and links for the experiment.
- The two extreme step limits and two intermediate values at five screen widths. Both sliders accept keyboard input and restore from the saved fragment.
- Every closing point in the four-note callback example on three versions, plus six schedules for the final queued note at five widths.
- All 27 choices of comparison signs for both input sets against the orders obtained by assigning integer ranks. The three mixed presets are also checked at five widths.

Use `npm run test:browser` with Chrome installed. Set `CHROME_PATH` if Chrome is outside the usual location.

The [data tests](test/evidence.test.mjs) include independent checks of the shape coordinates, inheritance of schema rules and album transitions. To compare saved results with the libraries themselves, follow the [replay workflow](https://github.com/kfir-contributes/kfir-contributes/blob/ci/replay-public-walkthroughs/.github/workflows/replay-walkthroughs.yml) for the exact revisions and build commands. For example, after installing the sibling [math.js](../natural-order/README.md) and [Ajv](../tagged-schema/README.md) examples with `npm ci --ignore-scripts`, run

```sh
node test/replay.mjs libraries
```

The standalone file contains only the viewer and its data. The Python and JavaScript replays run separately in the test environment.
