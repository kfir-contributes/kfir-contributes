# Five-minute walkthrough · A valid tile from the wrong place

[Leaflet merged PR #10691](https://github.com/Leaflet/Leaflet/pull/10691) on December 12, 2026. This example runs Leaflet's own request builder at [the merge commit](https://github.com/Leaflet/Leaflet/commit/d912d524ff5d7d49a3f8ed25b555811393ca2415) and its immediate parent.

## 0:00–1:00 · Predict the request

A map tile spans eastings 10 to 25 and northings 15 to 35. Its coordinate system declares northing first for WMS 1.3. Before running the example, write down the four numbers each server should receive.

| Protocol | Order | Expected `bbox` |
| --- | --- | --- |
| WMS 1.1.1 | west, south, east, north | `10,15,25,35` |
| WMS 1.3.0 with this CRS | south, west, north, east | `15,10,35,25` |

Both strings describe plausible rectangles. A server can return an image for either. Looking at the URL catches the error before a network request is made.

## 1:00–3:00 · Run the original and revised implementations

Use Git and Node.js 24 or later in an empty directory. The demo calls Leaflet's own URL generator and supplies fixed tile corners. It needs no package installation or map server.

```sh
git clone --depth 1 https://github.com/kfir-contributes/kfir-contributes.git portfolio
git init leaflet
git -C leaflet fetch --depth=2 https://github.com/Leaflet/Leaflet.git d912d524ff5d7d49a3f8ed25b555811393ca2415
git -C leaflet switch --detach fcecf38e383b7ce0e6924ff98d492a9e8f2ac181
node portfolio/walkthroughs/wms.mjs leaflet
```

The first assertion passes. The second prints `bbox=10,15,25,35` and exits with an assertion error. Now change only the Leaflet revision and run the same demo again.

```sh
git -C leaflet switch --detach d912d524ff5d7d49a3f8ed25b555811393ca2415
node portfolio/walkthroughs/wms.mjs leaflet
```

Both assertions pass. WMS 1.1.1 still emits `10,15,25,35`. WMS 1.3.0 emits `15,10,35,25`. [Demo source](wms.mjs)

## 3:00–4:00 · Explain the design decision

The original code recognized one built-in coordinate system by class identity. A custom coordinate system could use the same axis convention and still miss that check. The revision lets the CRS declare its axis order with a static `yx` property. Leaflet reads it when serializing a WMS 1.3 bounding box. Projection and tile geometry stay in their existing coordinate space. The property name came from upstream review. [Patch](https://github.com/Leaflet/Leaflet/pull/10691/files) · [Review discussion](https://github.com/Leaflet/Leaflet/pull/10691#discussion_r4885918332)

## 4:00–5:00 · Explain what the tests establish

The small demo isolates serialization. The PR's browser regression test attaches a real WMS layer to a map, uses a custom projected CRS, and requests tile (1, 0) at zoom 2. It switches protocol versions on that same layer and checks the resulting URL. A tile with identical x and y bounds could let an axis reversal slip through, so the test checks that the lower bounds differ. [Leaflet’s Chromium, Firefox and WebKit jobs](https://github.com/Leaflet/Leaflet/actions/runs/49014233024)

Would the fix accidentally change every WMS 1.3 request? [A second test](lab/test/wms.mjs) switches one layer from 1.3 to 1.1 and back. It checks uppercase and lowercase parameter names, the value of `CRS` or `SRS`, and the absence of stale parameters. Here are the [recorded bounding boxes](lab/data/wms.json).

| Coordinate system | WMS 1.1.1 on both revisions | Original WMS 1.3.0 | Merged WMS 1.3.0 |
| --- | --- | --- | --- |
| Custom, northing first | `10,15,25,35` | `10,15,25,35` | **`15,10,35,25`** |
| Custom, easting first | `10,15,25,35` | `10,15,25,35` | `10,15,25,35` |
| Built-in EPSG:4326 | `10,15,25,35` | `15,10,35,25` | `15,10,35,25` |

Only one cell should change between the two WMS 1.3 columns. An unconditional swap would break the second row. These tests check the request URL. A real server still has to implement the declared axis order.

```sh
git -C leaflet switch --detach fcecf38e383b7ce0e6924ff98d492a9e8f2ac181
node portfolio/walkthroughs/lab/test/wms.mjs leaflet original
git -C leaflet switch --detach d912d524ff5d7d49a3f8ed25b555811393ca2415
node portfolio/walkthroughs/lab/test/wms.mjs leaflet merged
```
