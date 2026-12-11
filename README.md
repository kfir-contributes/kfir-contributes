# Kfir · Open-source engineering

## Leaflet · Getting the right map tile

A map server can return a perfectly valid image of the wrong place. In Web Map Service (WMS) 1.3, some coordinate systems expect northing before easting in the requested bounding box. Leaflet recognized that ordering for one built-in coordinate system. The patch lets a custom coordinate system declare its own axis order.

The regression test requests the same asymmetric tile bounds under WMS 1.1 and 1.3. Swapping the axes changes the expected URL, so the test can catch a geographic error even when the server would return a successful response. During upstream review, the maintainer suggested naming the property for the coordinate system itself. The revision uses that name, `yx`, and passed the Chromium suite, build, lint, and type checks.

**Upstream PR under review** · [Patch and regression test](https://github.com/Leaflet/Leaflet/pull/10691/files) · [Maintainer discussion](https://github.com/Leaflet/Leaflet/pull/10691#discussion_r4885918332) · [Test run](https://github.com/kfir-contributes/Leaflet/actions/runs/48884369082)

[Five-minute walkthrough with a runnable before-and-after demo](https://github.com/kfir-contributes/kfir-contributes/blob/showcase/walkthroughs/leaflet-wms.md)

## Mapbox Polylabel · Knowing when a geometric search is finished

Polylabel searches for the center of the largest circle that fits inside a polygon. On a 32 by 2 rectangle, the initial center already has clearance 1. A larger circle cannot fit across a shape only 2 units wide. Checking that bound before subdividing reduced the search from **116,466 probes to 2** at precision 0.001. Both versions returned the same point, (16, 1), and the same radius. For shapes whose initial candidates fall short of the bound, the subdivision search still runs.

**Tested fork patch, shared upstream** · [Implementation and regression test](https://github.com/kfir-contributes/polylabel/commit/566e1e556031ababb35e922437e4c70c4660e57e) · [Reproducible comparison](https://github.com/kfir-contributes/polylabel/actions/runs/48889752564) · [Upstream discussion](https://github.com/mapbox/polylabel/issues/101#issuecomment-7637114787)

## Python · Regression testing and debugging

| Project | What the evidence shows |
| --- | --- |
| **python-jsonschema** | Would the tests catch a regression in just one schema draft? Disabling minimum validation for Draft 4 left the original message test passing. The expanded test failed on Draft 4 and identified the affected rule. [Regression tests on the fork](https://github.com/kfir-contributes/jsonschema/commit/f270189a53479edb9bb56dcda0130d1f1b088efd) |
| **Jupyter nbconvert** | A notebook link to `#A1` missed a heading rendered as `a1`. Running the same input through the notebook exporter and through standalone Pandoc produced the same mismatch, narrowing the search beyond the notebook template. [Upstream diagnosis](https://github.com/jupyter/nbconvert/issues/1627#issuecomment-7636220544) · [Runnable comparison](https://github.com/kfir-contributes/nbconvert/commit/9df5636) · [Ubuntu run](https://github.com/kfir-contributes/nbconvert/actions/runs/48652324079) |

## TypeScript and browser behavior

- **Ajv · Discriminated unions.** Three compiler examples exposed a compatibility constraint. Requiring a complete schema in every branch catches a missing field, but also rejects a valid schema that checks a shared field on the parent. [Type-check results and upstream design question](https://github.com/ajv-validator/ajv/issues/2567#issuecomment-7600119066)
- **Leaflet · Mobile pinch zoom.** A Chrome DevTools Protocol test checks where both fingers land, then sends the same gesture over a marker and over the map background. Across Leaflet 1.7.1 and 1.9.4, all four cases zoomed from level 13 to 16 in Chrome mobile emulation. Physical Android behavior remains open. [Test code](https://github.com/kfir-contributes/Leaflet/blob/9238c47/marker_pinch.py) · [Browser run](https://github.com/kfir-contributes/Leaflet/actions/runs/48887948673) · [Upstream report](https://github.com/Leaflet/Leaflet/issues/9258#issuecomment-7636800635)
