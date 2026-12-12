# Kfir · Open-source engineering

[JavaScript mapping](#leaflet--getting-the-right-map-tile) · [Python parsing](#sqlfluff--one-statement-or-two) · [TypeScript ordering](#mathjs--a-sorting-cycle-in-three-strings) · [Geometry](#mapbox-polylabel--knowing-when-a-geometric-search-is-finished) · [Concurrency](#mido--closing-a-midi-input-without-leaving-readers-blocked)

[Replay the Leaflet, SQLFluff and Mido examples on pinned revisions](https://github.com/kfir-contributes/kfir-contributes/actions/runs/48983021688)

## Leaflet · Getting the right map tile

A map server can return a perfectly valid image of the wrong place. In Web Map Service (WMS) 1.3, some coordinate systems expect northing before easting in the requested bounding box. Leaflet recognized that ordering for one built-in coordinate system. The patch lets a custom coordinate system declare its own axis order.

The regression test requests the same asymmetric tile bounds under WMS 1.1 and 1.3. Swapping the axes changes the expected URL, so the test can catch a geographic error even when the server would return a successful response. During upstream review, the maintainer suggested naming the property for the coordinate system itself. The revision uses that name, `yx`, and passed the Chromium suite, build, lint, and type checks.

**Upstream PR under review** · [Patch and regression test](https://github.com/Leaflet/Leaflet/pull/10691/files) · [Maintainer discussion](https://github.com/Leaflet/Leaflet/pull/10691#discussion_r4885918332) · [Test run](https://github.com/kfir-contributes/Leaflet/actions/runs/48884369082)

[Five-minute walkthrough with a runnable before-and-after demo](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/leaflet-wms.md)

## SQLFluff · One statement or two?

SQLFluff rejected a valid PostgreSQL list of schemas at the first comma. A second input revealed a quieter failure. The parser read `ALTER DATABASE db SET default_transaction_read_only = ON;` as **two statements with zero errors**.

The Python patch reuses the existing list grammar and keeps the setting attached to its database. The regression fixtures check the shape of the parse tree. The runnable demo also checks that a trailing comma still fails and a real second statement stays separate.

**Tested fork patch** · [Issue and reporter’s reply](https://github.com/sqlfluff/sqlfluff/issues/9479#issuecomment-7638839081) · [Code and fixtures](https://github.com/kfir-contributes/sqlfluff/commit/ae54782f3d601739f96ca805d77b0bcf41f5fe54) · [Python suite](https://github.com/kfir-contributes/sqlfluff/actions/runs/48981137456) · [Rust-enabled suite](https://github.com/kfir-contributes/sqlfluff/actions/runs/48982644468) · [Replay seven cases](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/database-settings.md)

## math.js · A sorting cycle in three strings

Can every comparison reverse correctly and still produce an impossible ordering? In math.js 15.3.0, natural sorting ranks `"0.5" < "1e-7" < "1e-6" < "0.5"`. Each pair gives opposite signs when reversed. The cycle comes from mixing numeric and text comparisons at the point where JavaScript switches to scientific notation.

A TypeScript checker builds a directed graph from the comparisons and looks for triangles. Its tests compare the search with direct enumeration across 4,096 small comparison tables.

**Reproducible finding** · [Maintainer’s question](https://github.com/josdejong/mathjs/issues/3855#issuecomment-7320209393) · [Run the example](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/natural-order/README.md) · [TypeScript search](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/natural-order/cycle.ts) · [Tests](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/natural-order/cycle.test.ts)

## Mapbox Polylabel · Knowing when a geometric search is finished

Polylabel searches for the center of the largest circle that fits inside a polygon. On a 32 by 2 rectangle, the initial center already has clearance 1. A larger circle cannot fit across a shape only 2 units wide. Checking that bound before subdividing reduced the search from **116,466 probes to 2** at precision 0.001. Both versions returned the same point, (16, 1), and the same radius. For shapes whose initial candidates fall short of the bound, the subdivision search still runs.

**Tested fork patch, shared upstream** · [Implementation and regression test](https://github.com/kfir-contributes/polylabel/commit/566e1e556031ababb35e922437e4c70c4660e57e) · [Reproducible comparison](https://github.com/kfir-contributes/polylabel/actions/runs/48889752564) · [Upstream discussion](https://github.com/mapbox/polylabel/issues/101#issuecomment-7637114787)

## Mido · Closing a MIDI input without leaving readers blocked

When a device closes, a reader waiting on an empty queue needs a wake-up signal. The Python patch puts a private marker behind any pending notes and passes it between readers. A simulated device exercised **600 shutdowns** with two readers. All 2,985 notes arrived exactly once, and both readers exited on every run.

**Tested fork patch** · [Issue #332](https://github.com/mido/mido/issues/332) · [Code and tests](https://github.com/kfir-contributes/mido/commit/c1cd9e1af5c45e22f6a38540466d5d03c2450609) · [Reproduce the race](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/rtmidi-close.md)

## More Python investigations

| Project | What the evidence shows |
| --- | --- |
| **python-jsonschema** | Would the tests catch a regression in just one schema draft? Disabling minimum validation for Draft 4 left the original message test passing. The expanded test failed on Draft 4 and identified the affected rule. [Regression tests on the fork](https://github.com/kfir-contributes/jsonschema/commit/f270189a53479edb9bb56dcda0130d1f1b088efd) |
| **Jupyter nbconvert** | A notebook link to `#A1` missed a heading rendered as `a1`. Running the same input through the notebook exporter and through standalone Pandoc produced the same mismatch, narrowing the search beyond the notebook template. [Upstream diagnosis](https://github.com/jupyter/nbconvert/issues/1627#issuecomment-7636220544) · [Runnable comparison](https://github.com/kfir-contributes/nbconvert/commit/9df5636) · [Ubuntu run](https://github.com/kfir-contributes/nbconvert/actions/runs/48652324079) |

## TypeScript and browser behavior

- **Ajv · Discriminated unions.** Three compiler examples exposed a compatibility constraint. Requiring a complete schema in every branch catches a missing field, but also rejects a valid schema that checks a shared field on the parent. [Type-check results and upstream design question](https://github.com/ajv-validator/ajv/issues/2567#issuecomment-7600119066)
- **Leaflet · Mobile pinch zoom.** A Chrome DevTools Protocol test checks where both fingers land, then sends the same gesture over a marker and over the map background. Across Leaflet 1.7.1 and 1.9.4, all four cases zoomed from level 13 to 16 in Chrome mobile emulation. Physical Android behavior remains open. [Test code](https://github.com/kfir-contributes/Leaflet/blob/9238c47/marker_pinch.py) · [Browser run](https://github.com/kfir-contributes/Leaflet/actions/runs/48887948673) · [Upstream report](https://github.com/Leaflet/Leaflet/issues/9258#issuecomment-7636800635)
