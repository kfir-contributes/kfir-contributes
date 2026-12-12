# Kfir · Open-source engineering

I investigate bugs in Python, TypeScript and JavaScript libraries. Try changing the start of a path, reversing a comparison or stepping through a database lookup. Each example links the behavior to the code and tests.

**[Download the eight interactive examples (ZIP)](https://github.com/kfir-contributes/kfir-contributes/archive/c8bb4c9eec64d39684c249c32861ec6b493c0916.zip)** · [Viewer source](https://github.com/kfir-contributes/kfir-contributes/tree/showcase/walkthroughs/lab) · [Quick tour](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/lab/README.md)

Extract the ZIP and open `index.html` in a browser. It works offline. **Print brief** gives you a one-page summary.

[Linux tests and reproducible build](https://github.com/kfir-contributes/kfir-contributes/actions/runs/49007233170) · [Exact revisions and commands](https://github.com/kfir-contributes/kfir-contributes/blob/dd603dd4a9d6655d864942682b3b5c24f72a601c/.github/workflows/replay-walkthroughs.yml)

[Leaflet PR](https://github.com/Leaflet/Leaflet/pull/10691) · [math.js](#mathjs--a-sorting-cycle-in-three-strings) · [beets](#beets--a-filename-that-never-existed) · [Turf](#turf--the-missing-corner) · [SQLFluff](#sqlfluff--one-statement-or-two) · [Ajv](#ajv--a-missing-field-in-a-union) · [Mido](#mido--closing-a-midi-input) · [Polylabel](#mapbox-polylabel--knowing-when-to-stop-searching)

## Leaflet · Getting the right map tile

**Upstream PR under review** · JavaScript · [Patch and browser test](https://github.com/Leaflet/Leaflet/pull/10691/files) · [Reviewer feedback](https://github.com/Leaflet/Leaflet/pull/10691#discussion_r4885918332) · [Revision](https://github.com/Leaflet/Leaflet/pull/10691#discussion_r4894452081)

A map server can return a valid image of the wrong place. Some coordinate systems list northing before easting. Leaflet recognized that order for one built-in system. The patch lets a custom coordinate system declare its axis order through `yx`, a name suggested during review.

The test uses asymmetric bounds so swapping the axes changes the request. The same tile must produce `10,15,25,35` under WMS 1.1 and `15,10,35,25` under WMS 1.3 for this coordinate system. [Run the example](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/leaflet-wms.md) · [Chromium, build, lint and type checks](https://github.com/kfir-contributes/Leaflet/actions/runs/48884369082)

## math.js · A sorting cycle in three strings

**Acknowledged upstream** · TypeScript · [Maintainer’s question](https://github.com/josdejong/mathjs/issues/3855#issuecomment-7320209393) · [Counterexample](https://github.com/josdejong/mathjs/issues/3855#issuecomment-7653089561) · [Graph search](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/natural-order/cycle.ts) · [Tests](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/natural-order/cycle.test.ts)

Can every comparison reverse correctly and still produce an impossible ordering? In math.js 15.3.0, natural sorting ranks `"0.5" < "1e-7" < "1e-6" < "0.5"`. Each pair gives opposite signs when reversed. Mixing numeric and text comparisons creates the cycle.

[gwhitney updated the issue](https://github.com/josdejong/mathjs/issues/3855#issuecomment-7656102236) to include this failure and confirmed the example will help evaluate a future fix.

A triangle search finds the cycle. Ties need a stronger check. If 0 ties 1 and 1 ties 2, can 2 still outrank 0? A [TypeScript verifier](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/natural-order/audit.md) returns the conflicting inputs in quadratic time and linear space. It agreed with an independent check on **78,732 comparison tables**. [Run the example and trace the conversions](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/natural-order/README.md)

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
