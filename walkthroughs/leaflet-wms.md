# Five-minute walkthrough · A valid tile from the wrong place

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
git clone --branch fix/wms-coordinate-axis-order https://github.com/kfir-contributes/Leaflet.git leaflet
git -C leaflet switch --detach d2ca577a1fa011f80f552416a9a1cd4ae514f3a7
node portfolio/walkthroughs/wms.mjs leaflet
```

The first assertion passes. The second prints `bbox=10,15,25,35` and exits with an assertion error. Now change only the Leaflet revision and run the same demo again.

```sh
git -C leaflet switch --detach 3e7d04b2f1c7592fe9b66bbf8768f94a43c39ea9
node portfolio/walkthroughs/wms.mjs leaflet
```

Both assertions pass. WMS 1.1.1 still emits `10,15,25,35`. WMS 1.3.0 emits `15,10,35,25`. [Demo source](wms.mjs)

## 3:00–4:00 · Explain the design decision

The original code recognized one built-in coordinate system by class identity. A custom coordinate system could use the same axis convention and still miss that check. The revision lets the CRS declare its axis order with a static `yx` property. Leaflet reads it when serializing a WMS 1.3 bounding box. Projection and tile geometry stay in their existing coordinate space. The property name came from upstream review. [Patch](https://github.com/Leaflet/Leaflet/pull/10691/files) · [Review discussion](https://github.com/Leaflet/Leaflet/pull/10691#discussion_r4885918332)

## 4:00–5:00 · Explain what the tests establish

The small demo isolates serialization. The PR's browser regression test attaches a real WMS layer to a map, uses a custom projected CRS, and requests tile (1, 0) at zoom 2. It switches protocol versions on that same layer and checks the resulting URL. A tile with identical x and y bounds could let an axis reversal slip through, so the test checks that the lower bounds differ. [Browser test and full checks](https://github.com/kfir-contributes/Leaflet/actions/runs/48884369082)

**Question to practice:** What would break if the code swapped axes during projection instead? Trace where projected coordinates become a protocol-specific string, then explain why the WMS 1.1 assertion matters.
