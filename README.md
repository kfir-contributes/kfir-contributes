# Kfir · Python & TypeScript

I build data pipelines and web services. When I review a patch, I ask **what could still be wrong if every test passed?**

[LinkedIn](https://www.linkedin.com/in/kfir-contributes/) · [Eleven interactive examples](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/lab/README.md) · [Source and tests](https://github.com/kfir-contributes/kfir-contributes/tree/showcase/walkthroughs/lab) · [Verification](#verification)

| Contribution | What the test catches | Upstream |
| --- | --- | --- |
| [Leaflet](#leaflet--getting-the-right-map-tile) · JavaScript | A valid map request can return the [wrong region](https://github.com/Leaflet/Leaflet/pull/10691/files). | [Merged #10691](https://github.com/Leaflet/Leaflet/pull/10691) |
| [Lark](#lark--which-duplicate-parses-are-real) · Python | [Removing duplicate trees](https://github.com/lark-parser/lark/pull/1736/files) can erase a real interpretation. | [Open #1736](https://github.com/lark-parser/lark/pull/1736) |
| [Turf](#turf--the-missing-corner) · TypeScript | A path can close at the [wrong corner](https://github.com/Turfjs/turf/pull/3224/files). | [Open #3224](https://github.com/Turfjs/turf/pull/3224) |

## Turf · The missing corner

Start with a rectangle whose lower-left corner is at the origin. Move every side outward by one unit. The bottom edge moves down and the left edge moves left. Copying the first endpoint onto the last one closes the gap, but it tilts the left edge.

[![An open gap, a slanted side after copying the endpoint, and a correct right angle after intersecting the shifted edges.](https://raw.githubusercontent.com/kfir-contributes/kfir-contributes/showcase/walkthroughs/offset.svg)](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/closed-line-offsets.md)

The shifted edges should meet at `(−1, −1)`. The shortcut puts the corner at `(0, −1)`. Both paths pass a test for closure. Only one keeps the left edge vertical.

My [TypeScript patch](https://github.com/Turfjs/turf/pull/3224) intersects the two shifted edges. The [regression tests](https://github.com/Turfjs/turf/pull/3224/files) rotate the starting vertex and check each expected corner. [Walk through the geometry](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/closed-line-offsets.md)

<details>
<summary>How a second test caught a point sliding along a straight edge</summary>

**[Open PR · #3224](https://github.com/Turfjs/turf/pull/3224)** · TypeScript · [Issue #1735](https://github.com/Turfjs/turf/issues/1735) · [Patch and tests](https://github.com/Turfjs/turf/pull/3224/files) · [Fork test run](https://github.com/kfir-contributes/turf/actions/runs/49065391537)

The patch intersects the last and first shifted segments. Keeping each segment intact also prevents a short edge from losing its direction before the next join.

**The distance test missed a point sliding along a straight side.** The offset distance was right, but the first patch misplaced that point in 7,250 of 131,250 generated cases. The [revision](https://github.com/kfir-contributes/turf/commit/389ac9c8fa9824693b716ba740074bbe6c8fce53) passed them all. In **Turf → Split side**, reverse the path to see the [error the distance check missed](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/closed-line-offsets.md#can-the-right-distance-hide-a-wrong-point).

An [independent check](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/check-offsets.mjs) measures the signed distance at both ends of every edge. The patch passed **8,640 grid cases**. The copy shortcut failed all 3,744 closed cases.

Start the same outline at a different corner. The result should stay fixed. A [second check](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/closed-line-offsets.md#does-the-starting-point-matter) tried every start on 4,096 generated outlines. All 28,594 alternate starts preserved the coordinates. [Rebuild the diagram](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/closed-line-offsets.md) · [Open-line regression](https://github.com/kfir-contributes/turf/commit/556209452942bd59769c543961aca1597477510f)

</details>

## Lark · Which duplicate parses are real?

Two grammars read `abcdefgh`. Both returned 256 identical-looking trees. One grammar repeated steps that consumed no input. The other offered two real choices per letter. Keeping just one tree would discard 255 valid choices.

[![Two grammars with the same visible tree. Removing empty steps changes 256 results to one in the first grammar and preserves all 256 in the second.](https://raw.githubusercontent.com/kfir-contributes/kfir-contributes/showcase/walkthroughs/parse-trees.svg)](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/repeated-optionals.md)

My [Python patch](https://github.com/lark-parser/lark/pull/1736) takes redundant empty steps out of the loop when Earley keeps alternatives. An earlier version changed the default answer. A [regression test](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/repeated-optionals.md#when-the-default-answer-changed) checks both modes.

[Compiler and tests](https://github.com/lark-parser/lark/pull/1736/files) · [Upstream checks](https://github.com/lark-parser/lark/pull/1736/checks) · [Reproduce the ambiguity](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/repeated-optionals.md)

<details>
<summary>Parser limits, independent counts and separate compiler experiments</summary>

**[Open PR · #1736](https://github.com/lark-parser/lark/pull/1736)** · Python · [Issue #1436](https://github.com/lark-parser/lark/issues/1436) · [Compiler and tests](https://github.com/kfir-contributes/lark/compare/70bc2f773a047b2212e5af45771e9852b07e73f3...0d1919c4689c1753b2262382cf87316b4a309c90) · [Ten Python configurations](https://github.com/kfir-contributes/lark/actions/runs/49093751163)

When a caller asks for all interpretations, the patch moves the empty choice outside the repeated step. The [default answer](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/repeated-optionals.md#when-the-default-answer-changed) stays the same. An [independent counter](https://github.com/kfir-contributes/lark/blob/d9dba641e6778463e9f710c7a37885a9d510f91f/.github/check_repetitions.py) matched 10,287 of 13,716 cases before the patch and **all 13,716 afterward**. A [second check](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/repeated-optionals.md#counting-parses-without-listing-them) counted 2<sup>1024</sup> choices in 13,312 graph nodes without listing the trees.

**Scope.** Repeated placeholders can produce infinitely many visible results. The [open PR](https://github.com/lark-parser/lark/pull/1736) describes the remaining limitation. The optional-field experiments below are separate from that submission.

In **Lark → Fields**, switch from eight to nine optional letters. The number of valid inputs doubles while the fork starts sharing rules. For twelve letters this [compiler experiment](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/optional-fields.md) reduced **4,108 rules to 46**. Earley and LALR [agreed with the original](https://github.com/kfir-contributes/lark/actions/runs/49082741914/job/150981211356) on all 4,096 selections.

**When did the smaller grammar lose?** A [balanced version](https://github.com/kfir-contributes/lark/commit/e6c735c0e9cec4354b4cd7dfe40f11ef4e4c25df) cut setup time. LALR reductions per full twelve-letter record rose from 13 to 23. Including setup, the new version won at 1,000 records and lost at 200,000 in [six paired Windows runs](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/field-shapes/README.md). [Two Linux pairs](https://github.com/kfir-contributes/kfir-contributes/actions/runs/49090033151/job/151004233459) showed the same reversal.

The [viewer tests](https://github.com/kfir-contributes/kfir-contributes/blob/41da74318eaeb08b6858286a562d02aa44b6a607/walkthroughs/lab/test/fields.test.mjs) check 45,057 field positions across 8,190 inputs of varying widths. In **Tables**, the [TypeScript search](https://github.com/kfir-contributes/kfir-contributes/blob/41da74318eaeb08b6858286a562d02aa44b6a607/walkthroughs/lab/src/table-plan.ts) counts entries in the parser states. The [Python search](https://github.com/kfir-contributes/kfir-contributes/blob/41da74318eaeb08b6858286a562d02aa44b6a607/walkthroughs/field-shapes/shapes.py) counts right turns in the grouping tree. The two searches agreed on 1,758 plans. Lark verified the [table sizes and reductions](https://github.com/kfir-contributes/kfir-contributes/blob/41da74318eaeb08b6858286a562d02aa44b6a607/walkthroughs/field-shapes/verify.py) for all 2,055 ordered binary groupings through nine fields.

A [separate experiment](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/repeated-optionals.md#when-a-single-letter-has-117-parses) reduced 117 copies of one parse to a single result. In the control grammar, empty items had names and positions. The experiment preserved all 1,275 distinct trees.

A harder case appeared when one repetition sat inside another. An earlier patch returned three results for `ab` and six for `aabc`. In a group where letters stay in alphabetical order, every gap in those words can split or stay together. The right answers are **two and eight**. [All 3,114 nested checks passed](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/repeated-optionals.md#why-order-changes-the-count). In the viewer, choose **Lark → Groups** and reverse `ab` to force a split.

Raising the group limit from 49 to 50 made the parser report eight ways to split `aaa`. Only four are possible. The [range fix](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/repeated-optionals.md#why-the-limit-of-50-mattered) passed all 904 cases. With 51 letters and a limit of 50, it counted **2<sup>50</sup> − 1** groupings. Only the unsplit word exceeds that limit.

An earlier version broke [a second parser](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/repeated-optionals.md#the-counterexample-that-changed-the-fix) on `ab`. Another changed [which letters survived](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/repeated-optionals.md#when-two-rules-read-the-same-letters). The [intermediate compiler](https://github.com/kfir-contributes/lark/compare/70bc2f773a047b2212e5af45771e9852b07e73f3...82cdb472e72e34cef4598ae6a72c9ba8cbfdf472) avoided both regressions and left an existing filtering bug to [vera-rubin’s #1678](https://github.com/lark-parser/lark/pull/1678). A [four-way comparison](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/repeated-optionals.md#separating-two-fixes) verified that adding the repetition fix left **48,400 LALR results and 3,492 token checks** unchanged with or without #1678. [Run log](https://github.com/kfir-contributes/lark/actions/runs/49060215648)

</details>

## Leaflet · Getting the right map tile

A map tile could load successfully and show the wrong region. Leaflet recognized northing-first coordinates for one built-in system. A custom coordinate system can now declare that order through `yx`, a name suggested during review. The merge closed [an issue reported in February 2016](https://github.com/Leaflet/Leaflet/issues/4253).

The test deliberately uses unequal bounds. For the same tile, WMS 1.1 must send `10,15,25,35` and WMS 1.3 must send `15,10,35,25`. [Run the example](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/leaflet-wms.md) · [Upstream Chromium, Firefox and WebKit results](https://github.com/Leaflet/Leaflet/actions/runs/49014233024)

**[Merged upstream · #10691](https://github.com/Leaflet/Leaflet/commit/d912d524ff5d7d49a3f8ed25b555811393ca2415)** · JavaScript · [Patch and browser test](https://github.com/Leaflet/Leaflet/pull/10691/files) · [Reviewer feedback](https://github.com/Leaflet/Leaflet/pull/10691#discussion_r4885918332) · [Revision](https://github.com/Leaflet/Leaflet/pull/10691#discussion_r4894452081) · [Approval](https://github.com/Leaflet/Leaflet/pull/10691#pullrequestreview-6314788697)

## Verification

The [offline viewer](https://github.com/kfir-contributes/kfir-contributes/tree/showcase/walkthroughs/lab) uses TypeScript for the examples and Python and Node.js to replay them. Each chapter links to its evidence. The Lark demo uses an [earlier experiment](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/repeated-optionals.md). See the [PR](https://github.com/lark-parser/lark/pull/1736) for the submitted change.

**[Download eleven interactive examples (ZIP)](https://github.com/kfir-contributes/kfir-contributes/archive/942423319cde8657694258b9c19d2a97ca00ff80.zip)** · [Quick tour](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/lab/README.md) · [Recorded run](https://github.com/kfir-contributes/kfir-contributes/actions/runs/49090033151)

Extract the archive and open `index.html`. Try **Turf** to inspect a missing corner or **Lark → Tables** to see why one field can take 63 steps or six. **Print brief** gives you a one-page summary with links to code and tests.

<details>
<summary>Build instructions, pinned revisions and download checksum</summary>

[Linux results for all eleven examples](https://github.com/kfir-contributes/kfir-contributes/actions/runs/49090033151) · [Exact revisions and commands](https://github.com/kfir-contributes/kfir-contributes/blob/ae699be3807748b19f836ef4247a3d8602879809/.github/workflows/replay-walkthroughs.yml) · [Viewer source](https://github.com/kfir-contributes/kfir-contributes/tree/41da74318eaeb08b6858286a562d02aa44b6a607/walkthroughs/lab)

Linux rebuilds the viewer, runs its 35 tests and replays the examples against pinned source revisions. Chrome checks 310 layouts offline. The parser checks cover both engines at all twelve field widths and compare construction cost with repeated use. The rolling-rank checks compile six revisions, verify the saved results and compare two scan limits across 254 inputs. A separate timing test uses pandas on the same arrays. Timings vary between runs. To verify the download, compare the SHA-256 of the extracted `index.html` with the value below.

```text
5c1160fd5673b506b282bfaa5f740ba254830eca024324081a77ca3a07ea6a14
```

</details>

## More engineering work

[Bottleneck](#bottleneck--reusing-a-moving-window) · [math.js](#mathjs--a-sorting-cycle-in-three-strings) · [Six more case studies](#six-more-case-studies)

### Bottleneck · Reusing a moving window

With a 4,096-value window, a one-position shift could trigger 4,095 repeated comparisons. The patch sorts overlapping blocks and updates counts in a Fenwick tree. Scratch space grows with the window size. [Python and C study on the fork](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/moving-ranks.md)

<details>
<summary>Compare the benchmark, timing limits and precision tests</summary>

**Tested fork patch** · Python and C · [Issue #466](https://github.com/pydata/bottleneck/issues/466) · [Patch, tests and benchmark](https://github.com/kfir-contributes/bottleneck/compare/e369acbfaeb3bf4c84864a8613f7b1271fb39b74...c078565f09c4dd040a7e632b034cf51ba2e86c49) · [Timing study](https://github.com/kfir-contributes/bottleneck/actions/runs/49038880886) · [Fork checks](https://github.com/kfir-contributes/bottleneck/actions/runs/49072370115)

[![A Linux benchmark with 32,768 inputs and a 4,096-value window. The random case fell from 317.029 ms to 7.388 ms.](https://raw.githubusercontent.com/kfir-contributes/kfir-contributes/showcase/walkthroughs/rank-times.svg)](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/moving-ranks.md)

The [precision fix](https://github.com/kfir-contributes/bottleneck/actions/runs/49049726660/job/150875613396) matched **3,623,724 outputs** on 720 arrays and passed all 399 wide-window checks against exact fractions. In that run the original took 342.59 ms and the revised patch took 8.25 ms. The original was faster when every reading was missing.

**Seven ranks, seven sorts.** Require all 4,096 readings. A gap every 4,096 positions leaves [no valid windows](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/moving-ranks.md#when-a-block-needs-no-sorting). Move the gaps one place farther apart and seven windows qualify. Scanning just those seven cut the median from [8.993 ms to 0.112 ms](https://github.com/kfir-contributes/bottleneck/actions/runs/49071961009/job/150947365835). The empty case got slightly slower. [Why stop at 32?](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/moving-ranks.md#seven-windows-and-seven-sorts) · [254 comparisons](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/lab/data/rank-sparse.csv)

**Can later data change an earlier rank?** Appending 125 readings switched algorithms and [changed seven of twelve earlier answers](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/moving-ranks.md#can-later-values-change-an-earlier-rank). One window contained only zeroes. Its rank went from missing to slightly negative. Keeping counts exact restored zero in both runs.

Two Linux builds repeated the original benchmark, going from [351.89 to 8.18 ms](https://github.com/kfir-contributes/kfir-contributes/actions/runs/49040861377/job/150846667973) and from [315.89 to 7.29 ms](https://github.com/kfir-contributes/kfir-contributes/actions/runs/49041255711/job/150847955724).

[Timing data](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/lab/data/rank-times.json) · [23 boundary cases](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/lab/data/rank-limits.csv) · [Instrumented tests](https://github.com/kfir-contributes/bottleneck/actions/runs/49071961009/job/150947365571)

</details>

### math.js · A sorting cycle in three strings

In math.js 15.3.0, natural sorting ranks `"0.5" < "1e-7" < "1e-6" < "0.5"`. Each pair gives opposite signs when reversed. Mixing numeric and text comparisons creates the cycle.

[gwhitney updated the issue](https://github.com/josdejong/mathjs/issues/3855#issuecomment-7656102236) to include this failure and confirmed the example will help evaluate a future fix.

<details>
<summary>Check transitivity, ties and mixed types</summary>

**Acknowledged upstream** · TypeScript · [Maintainer’s question](https://github.com/josdejong/mathjs/issues/3855#issuecomment-7320209393) · [Counterexample](https://github.com/josdejong/mathjs/issues/3855#issuecomment-7653089561) · [Graph search](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/natural-order/cycle.ts) · [Tests](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/natural-order/cycle.test.ts)

A triangle search finds the cycle. Ties need a stronger check. Two tied items must compare the same way against every third item. A [TypeScript verifier](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/natural-order/audit.md) returns the conflicting inputs in quadratic time and linear space. It agreed with an independent check on **78,732 comparison tables**. [Run the example and trace the conversions](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/natural-order/README.md)

**A separate experiment.** Replacing the text comparator removed the string cycle. The [mixed-type cycle](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/natural-order/mixed.md) survived. In one sample of 36 values, keeping BigInts and numbers together removed all 272 cycles by changing only Boolean–BigInt comparisons. [TypeScript control](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/natural-order/mixed.ts) · [Exact numeric checks](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/natural-order/mixed.test.ts)

</details>

### Six more case studies

<details>
<summary>Explore beets, SQLFluff, MapLibre, Ajv, Mido and Polylabel</summary>

| Project | Problem and result | Evidence |
| --- | --- | --- |
| **beets** · Python | Concurrent edits could mix two album revisions in one filename. The fix passed 48 write schedules and 1,010 operation sequences. | [Fork patch](https://github.com/kfir-contributes/beets/compare/53172a1e2ba1b4d9d038b5dc47cbbc7a947af0d7...a3d1085a9b23d3397c0c06972213f99186ba1a65) · [Two-connection test](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/album-paths.md) |
| **SQLFluff** · Python | A database setting could split into two commands without an error. The fork matched PostgreSQL on all 330 inputs, up from 34. | [Fork patch](https://github.com/kfir-contributes/sqlfluff/commit/ae54782f3d601739f96ca805d77b0bcf41f5fe54) · [Parser comparison](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/database-settings.md) |
| **MapLibre** · TypeScript | A sidebar displaced a flying map’s destination. The fix reached the requested pixel in all 70 cases. | [Fork patch](https://github.com/kfir-contributes/maplibre-gl-js/compare/7f8c5489e12a60171e63d2b6e505aec03a39c355...1b3d7d13080b46d163b77d1c7bf8cd2bfdb46965) · [Flight paths](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/flight-padding.md) |
| **Ajv** · TypeScript | A missing field check slipped through a tagged union. A static checker and runtime validation agreed on all 64 variants. | [Independent experiment](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/tagged-schema/README.md) |
| **Mido** · Python | Closing a MIDI input could strand waiting readers. Two readers exited in all 600 simulated shutdowns, with 2,985 notes delivered exactly once. | [Fork patch](https://github.com/kfir-contributes/mido/compare/d261ee41db32717fb73dfaa14162159fb6529ef5...dd5a2e278e48c6f11e500c80fd888845d5b6c22a) · [Race test](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/rtmidi-close.md) |
| **Mapbox Polylabel** · JavaScript | A geometric bound reduced a rectangle search from 116,466 probes to two. The center and radius stayed the same. | [Shared fork patch](https://github.com/mapbox/polylabel/issues/101#issuecomment-7637114787) · [Geometric proof](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/inradius.md) |

### beets · A filename that never existed

**Tested fork patch** · Python · [Issue #4944](https://github.com/beetbox/beets/issues/4944) · [Combined changes and tests](https://github.com/kfir-contributes/beets/compare/53172a1e2ba1b4d9d038b5dc47cbbc7a947af0d7...a3d1085a9b23d3397c0c06972213f99186ba1a65) · [Full suite](https://github.com/kfir-contributes/beets/actions/runs/49006702311)

One thread removes an album while another builds a filename. The destination should be `Band/Group/Song.flac` before removal or `Local/Track/Song.flac` afterward. The first patch stopped the crash, but a writer could still leave the reader with **`Band/Track/Song.flac`**.

| Checks passed | Original | First patch | Revised patch |
| --- | ---: | ---: | ---: |
| [Changes between operations](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/album-cache.md) | 62 / 1,010 | 1,010 / 1,010 | 1,010 / 1,010 |
| [Changes during filename generation](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/album-paths.md) | 12 / 48 | 24 / 48 | 48 / 48 |

The revision keeps one album for each path. A later lookup replaces a stale object, so a second filename can see an edit while the first finishes with its original values. The [two-connection test](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/album_paths.py) controls when the writer commits. The [query counter](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/album_cache.py) confirms 200 unchanged reads still need no extra queries.

### SQLFluff · One statement or two?

**Tested fork patch** · Python · [Issue and reporter’s reply](https://github.com/sqlfluff/sqlfluff/issues/9479#issuecomment-7638839081) · [Grammar and fixtures](https://github.com/kfir-contributes/sqlfluff/commit/ae54782f3d601739f96ca805d77b0bcf41f5fe54)

[Another contributor’s PR #9490](https://github.com/sqlfluff/sqlfluff/pull/9490) resolved this upstream. The same 330 inputs also matched PostgreSQL on [SQLFluff after the merge](https://github.com/sqlfluff/sqlfluff/commit/392f30c204f93adc66491ab4a88c50b1e4301599).

The original SQLFluff parser rejected a valid PostgreSQL list of schemas at the first comma. A second input revealed a quieter failure. The parser read `ALTER DATABASE db SET default_transaction_read_only = ON;` as **two statements with zero errors**.

The patch reuses the existing list grammar and keeps the setting attached to its database. On **330 generated inputs**, the original code matched PostgreSQL’s parser on 34. The patch matched all 330 on statement boundaries, scope, assignment kind, parameter and ordered values.

[Seven worked examples](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/database-settings.md) · [PostgreSQL comparison](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/postgres_reference.py) · [Python suite](https://github.com/kfir-contributes/sqlfluff/actions/runs/48981137456) · [Rust-enabled suite](https://github.com/kfir-contributes/sqlfluff/actions/runs/48982644468)

### MapLibre · A 40-pixel miss

**Tested fork patch** · TypeScript · [Issue #6765](https://github.com/maplibre/maplibre-gl-js/issues/6765) · [Camera changes and tests](https://github.com/kfir-contributes/maplibre-gl-js/compare/7f8c5489e12a60171e63d2b6e505aec03a39c355...1b3d7d13080b46d163b77d1c7bf8cd2bfdb46965) · [6,775 tests passed](https://github.com/kfir-contributes/maplibre-gl-js/actions/runs/49011197271)

Open an 80-pixel sidebar while a map is flying to its destination. The camera stops. Let it keep flying and a second problem appears. The map still aims at pixel 256, even though the visible area now runs from 80 to 512. Its center is **pixel 296**.

[![Three flight paths. The original stops early, a partial fix misses by 40 pixels and the patch hits the target.](https://raw.githubusercontent.com/kfir-contributes/kfir-contributes/showcase/walkthroughs/flight.svg)](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/flight-padding.md)

The patch updates the target as the visible area changes. The test varies sidebar width, side and timing. The original reached the requested view **0 out of 70 times**. Keeping the flight alive worked **10 times**, all with zero padding. The patch worked **all 70 times**. [Reproduce all 210 flights in Chrome](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/flight-padding.md)

### Ajv · A missing field in a union

**Standalone TypeScript experiment** · [Upstream design question](https://github.com/ajv-validator/ajv/issues/2567#issuecomment-7600119066) · [Key-coverage checker](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/tagged-schema/coverage.ts) · [Run the comparison](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/tagged-schema/README.md)

A schema for cats and fish compiled even though the cat branch forgot a required field. The checker combines rules from the parent and each branch. Across **64 ways** to place two rules for a shared field, it identified the same 39 incomplete schemas as the runtime tests.

### Mido · Closing a MIDI input

**Tested fork patch** · Python · [Issue #332](https://github.com/mido/mido/issues/332) · [Code and tests](https://github.com/kfir-contributes/mido/compare/d261ee41db32717fb73dfaa14162159fb6529ef5...dd5a2e278e48c6f11e500c80fd888845d5b6c22a) · [Reproduce the race](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/rtmidi-close.md)

When a device closes, a reader waiting on an empty queue needs a wake-up signal. The patch puts a private marker behind any pending notes and passes it between readers. A simulated device exercised **600 shutdowns** with two readers. All 2,985 notes arrived exactly once, and both readers exited on every run.

Those tests missed a [callback that closes its own input](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/rtmidi-close.md#when-a-callback-closes-its-own-input). The first patch could send the marker to a music application. The revision stops delivery at the closing note, keeps later notes available and avoids a call to a deleted device. All **136 closing cases** and 17 open-port controls passed on a simulated driver.

One [final note](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/rtmidi-close.md#can-a-note-arrive-after-the-end) could still arrive after the reader stopped. The writer and the closer now use a separate lock. The closer takes it after the driver returns, so a driver waiting for the writer can finish. Across **204 simulated cases**, late notes fell from 68 to zero. The [Linux replay](https://github.com/kfir-contributes/kfir-contributes/actions/runs/49090033151/job/151004233388) reproduces the failure first, then runs the fix and all 133 tests.

### Mapbox Polylabel · Knowing when to stop searching

**Tested fork patch, shared upstream** · JavaScript · [Implementation and test](https://github.com/kfir-contributes/polylabel/commit/566e1e556031ababb35e922437e4c70c4660e57e) · [Measured comparison](https://github.com/kfir-contributes/polylabel/actions/runs/48889752564) · [Upstream discussion](https://github.com/mapbox/polylabel/issues/101#issuecomment-7637114787)

Polylabel searches for the largest circle that fits in a polygon. A 32 × 2 rectangle cannot contain a circle with radius greater than 1. Its center already achieves that radius. Checking the bound cut this search from **116,466 probes to 2** at precision 0.001, with the same center and radius.

[See the proof and run twelve comparisons](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/inradius.md) · [Independent geometry checks](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/inradius.mjs)

</details>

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
