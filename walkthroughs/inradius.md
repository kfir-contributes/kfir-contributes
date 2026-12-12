# Polylabel · When is a search already finished?

[Reported performance issue](https://github.com/mapbox/polylabel/issues/101) · [Fork patch and test](https://github.com/kfir-contributes/polylabel/commit/566e1e556031ababb35e922437e4c70c4660e57e) · [Discussion](https://github.com/mapbox/polylabel/issues/101#issuecomment-7637114787)

Polylabel chooses a label position with as much clearance as possible from the polygon’s edges, including holes. Start with a long rectangle. Its center is an excellent choice. The expensive part is proving that none of the other points can do better.

![At precision 0.001 only the horizontal rectangle needs fewer probes. The other three cases still take the ordinary search path.](inradius.svg)

The green circles use the **returned center and distance** at precision `0.001`. The dashed lines complete the axis-aligned bounding box. Each panel has its own scale. Counts compare candidate points examined by the original and revised code.

## A stopping rule with a proof

Any circle inside the polygon also fits inside its bounding box. A circle of radius *r* spans *2r* along both axes, so its radius cannot exceed half the shorter side of that box.

Polylabel already checks two candidates, the outer ring’s centroid and the center of its bounding box. If either candidate reaches the bound, no subdivision can improve the radius. Otherwise, the existing queue search runs unchanged.

For the 32 × 2 rectangle both versions return `(16, 1)` with radius `1`. Decreasing the allowed error makes the difference easy to measure.

| Precision | Original probes | Revised probes |
| ---: | ---: | ---: |
| 0.1 | 834 | 2 |
| 0.01 | 7,602 | 2 |
| 0.001 | 116,466 | 2 |

These are operation counts for one input. The algorithm still reads every vertex, and the counts do not measure elapsed time or peak memory.

## Three ways the shortcut could go wrong

The [test program](inradius.mjs) checks the clearance at the actual point independently of the library. It also checks the result against a known optimum, allowing the requested precision. Matching the old answer alone would miss a mistake shared by both versions.

- **Right triangle.** Neither initial candidate is optimal. A circle tangent to both legs has center `(r, r)`. Its distance to the hypotenuse is `(12 − 7r) / 5`. Equating this to `r` gives the optimum of 1. Stopping unconditionally misses it.
- **Square with a hole.** Both initial candidates lie in the hole. In the lower left corner the circle touches the two outer edges and the hole’s nearest corner at `(4, 4)`. Solving `r = √2 (4 − r)` gives `4 (2 − √2)`. Symmetry gives four equally good positions.
- **Tilted rectangle.** Rotating the coordinate axes to follow the sides gives a 20 × 5 rectangle, with optimal radius 2.5. The initial point already achieves it, but the axis-aligned box only gives a bound of 8. The shortcut cannot prove optimality, so the search continues.

At three precisions, all nine control runs must retain the original point, distance and probe count. This experiment covers a specific source of redundant work. It does not establish that every high-memory case in the issue has the same cause.

## Run the comparison

Use Git, Node.js 24 and npm in an empty directory with a POSIX shell. Both modules use the same locked dependencies.

```sh
git clone --depth 1 https://github.com/kfir-contributes/kfir-contributes.git portfolio
git clone --depth 2 --branch perf/bound-inscribed-circle-search https://github.com/kfir-contributes/polylabel.git polylabel
cd polylabel
git switch --detach 566e1e556031ababb35e922437e4c70c4660e57e
npm ci --ignore-scripts
npm test
git show c42103e00ff06eda287d25a0980541bb107571d9:polylabel.js > before.mjs
node ../portfolio/walkthroughs/inradius.mjs before.mjs polylabel.js
```

The program prints all twelve comparisons and checks the [generated illustration](inradius-plot.mjs) against the committed SVG. To see an intentional failure, pass `before.mjs` twice. Both versions then return a correct point, but the probe-count assertion catches the missing optimization.
