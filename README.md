# Kfir · Open-source engineering

[Leaflet merged a fix for map requests with reversed axes](https://github.com/Leaflet/Leaflet/pull/10691). [A math.js collaborator added a three-string counterexample to the issue](https://github.com/josdejong/mathjs/issues/3855#issuecomment-7656102236). The examples below show how to reproduce each failure, test a change and check what it still leaves open.

**[Download nine interactive examples (ZIP)](https://github.com/kfir-contributes/kfir-contributes/archive/6c899007d0060775879dac22ba42a28ba81be92b.zip)** · [Quick tour](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/lab/README.md) · [Source and verification](#verification)

Extract the ZIP and open `index.html` in a browser. It works offline. **Print brief** gives you a one-page summary.

[Leaflet PR](https://github.com/Leaflet/Leaflet/pull/10691) · [math.js](#mathjs--a-sorting-cycle-in-three-strings) · [MapLibre](#maplibre--a-40-pixel-miss) · [beets](#beets--a-filename-that-never-existed) · [Turf](#turf--the-missing-corner) · [SQLFluff](#sqlfluff--one-statement-or-two) · [Ajv](#ajv--a-missing-field-in-a-union) · [Mido](#mido--closing-a-midi-input) · [Polylabel](#mapbox-polylabel--knowing-when-to-stop-searching)

## Leaflet · Getting the right map tile

**[Merged upstream · #10691](https://github.com/Leaflet/Leaflet/commit/d912d524ff5d7d49a3f8ed25b555811393ca2415)** · JavaScript · [Patch and browser test](https://github.com/Leaflet/Leaflet/pull/10691/files) · [Reviewer feedback](https://github.com/Leaflet/Leaflet/pull/10691#discussion_r4885918332) · [Revision](https://github.com/Leaflet/Leaflet/pull/10691#discussion_r4894452081) · [Approval](https://github.com/Leaflet/Leaflet/pull/10691#pullrequestreview-6314788697)

A map server can return a valid image of the wrong place. Some coordinate systems list northing before easting. Leaflet recognized that order for one built-in system. The patch lets a custom coordinate system declare its axis order through `yx`, a name suggested during review.

The test uses asymmetric bounds so swapping the axes changes the request. The same tile must produce `10,15,25,35` under WMS 1.1 and `15,10,35,25` under WMS 1.3 for this coordinate system. [Run the example](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/leaflet-wms.md) · [Upstream Chromium, Firefox and WebKit results](https://github.com/Leaflet/Leaflet/actions/runs/49014233024)

## math.js · A sorting cycle in three strings

**Acknowledged upstream** · TypeScript · [Maintainer’s question](https://github.com/josdejong/mathjs/issues/3855#issuecomment-7320209393) · [Counterexample](https://github.com/josdejong/mathjs/issues/3855#issuecomment-7653089561) · [Graph search](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/natural-order/cycle.ts) · [Tests](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/natural-order/cycle.test.ts)

Can every comparison reverse correctly and still produce an impossible ordering? In math.js 15.3.0, natural sorting ranks `"0.5" < "1e-7" < "1e-6" < "0.5"`. Each pair gives opposite signs when reversed. Mixing numeric and text comparisons creates the cycle.

[gwhitney updated the issue](https://github.com/josdejong/mathjs/issues/3855#issuecomment-7656102236) to include this failure and confirmed the example will help evaluate a future fix.

A triangle search finds the cycle. Ties need a stronger check. If 0 ties 1 and 1 ties 2, can 2 still outrank 0? A [TypeScript verifier](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/natural-order/audit.md) returns the conflicting inputs in quadratic time and linear space. It agreed with an independent check on **78,732 comparison tables**. [Run the example and trace the conversions](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/natural-order/README.md)

## MapLibre · A 40-pixel miss

**Tested fork patch** · TypeScript · [Issue #6765](https://github.com/maplibre/maplibre-gl-js/issues/6765) · [Camera changes and tests](https://github.com/kfir-contributes/maplibre-gl-js/compare/7f8c5489e12a60171e63d2b6e505aec03a39c355...1b3d7d13080b46d163b77d1c7bf8cd2bfdb46965) · [6,775 tests passed](https://github.com/kfir-contributes/maplibre-gl-js/actions/runs/49011197271)

Open an 80-pixel sidebar while a map is flying to its destination. The camera stops. Let it keep flying and a second problem appears. The map still aims at pixel 256, even though the visible area now runs from 80 to 512. Its center is **pixel 296**.

[![Three flight paths. The original stops early, a partial fix misses by 40 pixels and the patch hits the target.](https://raw.githubusercontent.com/kfir-contributes/kfir-contributes/showcase/walkthroughs/flight.svg)](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/flight-padding.md)

The patch updates the target as the visible area changes. The test varies sidebar width, side and timing. The original reached the requested view **0 out of 70 times**. Keeping the flight alive worked **10 times**, all with zero padding. The patch worked **all 70 times**. [Reproduce all 210 flights in Chrome](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/flight-padding.md)

## beets · A filename that never existed

**Tested fork patch** · Python · [Issue #4944](https://github.com/beetbox/beets/issues/4944) · [Combined changes and tests](https://github.com/kfir-contributes/beets/compare/53172a1e2ba1b4d9d038b5dc47cbbc7a947af0d7...a3d1085a9b23d3397c0c06972213f99186ba1a65) · [Full suite](https://github.com/kfir-contributes/beets/actions/runs/49006702311)

One thread removes an album while another builds a filename. The destination should be `Band/Group/Song.flac` before removal or `Local/Track/Song.flac` afterward. The first patch stopped the crash, but a writer could still leave the reader with **`Band/Track/Song.flac`**.

| Checks passed | Original | First patch | Revised patch |
| --- | ---: | ---: | ---: |
| [Changes between operations](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/album-cache.md) | 62 / 1,010 | 1,010 / 1,010 | 1,010 / 1,010 |
| [Changes during filename generation](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/album-paths.md) | 12 / 48 | 24 / 48 | 48 / 48 |

The revision keeps one album for each path. A later lookup replaces a stale object, so a second filename can see an edit while the first finishes with its original values. The [two-connection test](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/album_paths.py) controls when the writer commits. The [query counter](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/album_cache.py) confirms 200 unchanged reads still need no extra queries.

## Turf · The missing corner

**Tested fork patch** · TypeScript · [Issue #1735](https://github.com/Turfjs/turf/issues/1735) · [Implementation and regression tests](https://github.com/kfir-contributes/turf/commit/016eed564eba8c9f10b576472689b97906f09da2) · [Full workspace run](https://github.com/kfir-contributes/turf/actions/runs/48988837528)

Offset a closed outline and the last edge can miss the first. The two plots below use the actual coordinates returned by the original and revised builds for the same rectangle.

[![A one-degree offset leaves a gap on the original rectangle and a joined corner on the revised rectangle.](https://raw.githubusercontent.com/kfir-contributes/kfir-contributes/showcase/walkthroughs/offset.svg)](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/closed-line-offsets.md)

The fix calculates each corner from two intact segments. A test checks the exact inset of a concave shape from **six starting corners in both directions**. All twelve cases failed before the change. [Rebuild the diagram](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/closed-line-offsets.md) · [Plotting code](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/offset.mjs)

## SQLFluff · One statement or two?

**Tested fork patch** · Python · [Issue and reporter’s reply](https://github.com/sqlfluff/sqlfluff/issues/9479#issuecomment-7638839081) · [Grammar and fixtures](https://github.com/kfir-contributes/sqlfluff/commit/ae54782f3d601739f96ca805d77b0bcf41f5fe54)

SQLFluff rejected a valid PostgreSQL list of schemas at the first comma. A second input revealed a quieter failure. The parser read `ALTER DATABASE db SET default_transaction_read_only = ON;` as **two statements with zero errors**.

The patch reuses the existing list grammar and keeps the setting attached to its database. On **330 generated inputs**, the original code matched PostgreSQL’s parser on 34. The patch matched all 330 on statement boundaries, scope, assignment kind, parameter and ordered values.

[Seven worked examples](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/database-settings.md) · [PostgreSQL comparison](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/postgres_reference.py) · [Python suite](https://github.com/kfir-contributes/sqlfluff/actions/runs/48981137456) · [Rust-enabled suite](https://github.com/kfir-contributes/sqlfluff/actions/runs/48982644468)

## Ajv · A missing field in a union

**Standalone TypeScript experiment** · [Upstream design question](https://github.com/ajv-validator/ajv/issues/2567#issuecomment-7600119066) · [Key-coverage checker](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/tagged-schema/coverage.ts) · [Run the comparison](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/tagged-schema/README.md)

A schema for cats and fish compiled even though the cat branch forgot a required field. The checker combines rules from the parent and each branch. Across **64 ways** to place two rules for a shared field, it identified the same 39 incomplete schemas as the runtime tests.

## Mido · Closing a MIDI input

**Tested fork patch** · Python · [Issue #332](https://github.com/mido/mido/issues/332) · [Code and tests](https://github.com/kfir-contributes/mido/commit/c1cd9e1af5c45e22f6a38540466d5d03c2450609) · [Reproduce the race](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/rtmidi-close.md)

When a device closes, a reader waiting on an empty queue needs a wake-up signal. The patch puts a private marker behind any pending notes and passes it between readers. A simulated device exercised **600 shutdowns** with two readers. All 2,985 notes arrived exactly once, and both readers exited on every run.

## Mapbox Polylabel · Knowing when to stop searching

**Tested fork patch, shared upstream** · JavaScript · [Implementation and test](https://github.com/kfir-contributes/polylabel/commit/566e1e556031ababb35e922437e4c70c4660e57e) · [Measured comparison](https://github.com/kfir-contributes/polylabel/actions/runs/48889752564) · [Upstream discussion](https://github.com/mapbox/polylabel/issues/101#issuecomment-7637114787)

Polylabel searches for the largest circle that fits in a polygon. A 32 × 2 rectangle cannot contain a circle with radius greater than 1. Its center already achieves that radius. Checking the bound cut this search from **116,466 probes to 2** at precision 0.001, with the same center and radius.

[See the proof and run twelve comparisons](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/inradius.md) · [Independent geometry checks](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/inradius.mjs)

## Verification

[Linux results for all nine examples](https://github.com/kfir-contributes/kfir-contributes/actions/runs/49015168311) · [Exact revisions and commands](https://github.com/kfir-contributes/kfir-contributes/blob/8f0f3d08db43cdef583db16b01fd3e9edd063be3/.github/workflows/replay-walkthroughs.yml) · [Viewer source](https://github.com/kfir-contributes/kfir-contributes/tree/1d1a08f1c081f85f81af328640b9fbd1004effe7/walkthroughs/lab)

The Linux run rebuilds the offline viewer, checks its SHA-256 digest and tests the examples against the linked code. To verify your copy, hash the extracted `index.html` file.

```text
6e833872a35828b1ea2e37a2de70effbabbacde92c8868648e3c4a5fc0471657
```

<details>
<summary>Additional regression tests and investigations</summary>

### Python

| Project | What the evidence shows |
| --- | --- |
| **python-jsonschema** | Would the tests catch a regression in just one schema draft? Disabling minimum validation for Draft 4 left the original message test passing. The expanded test failed on Draft 4 and identified the affected rule. [Regression tests on the fork](https://github.com/kfir-contributes/jsonschema/commit/f270189a53479edb9bb56dcda0130d1f1b088efd) |
| **Jupyter nbconvert** | A notebook link to `#A1` missed a heading rendered as `a1`. Running the same input through the notebook exporter and through standalone Pandoc produced the same mismatch, narrowing the search beyond the notebook template. [Upstream diagnosis](https://github.com/jupyter/nbconvert/issues/1627#issuecomment-7636220544) · [Runnable comparison](https://github.com/kfir-contributes/nbconvert/commit/9df5636) · [Ubuntu run](https://github.com/kfir-contributes/nbconvert/actions/runs/48652324079) |

### Browser behavior

- **Leaflet · Mobile pinch zoom.** A Chrome DevTools Protocol test checks where both fingers land, then sends the same gesture over a marker and over the map background. Across Leaflet 1.7.1 and 1.9.4, all four cases zoomed from level 13 to 16 in Chrome mobile emulation. Physical Android behavior remains open. [Test code](https://github.com/kfir-contributes/Leaflet/blob/9238c47/marker_pinch.py) · [Browser run](https://github.com/kfir-contributes/Leaflet/actions/runs/48887948673) · [Upstream report](https://github.com/Leaflet/Leaflet/issues/9258#issuecomment-7636800635)

</details>
