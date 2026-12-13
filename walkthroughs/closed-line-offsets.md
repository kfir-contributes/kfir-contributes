# Turf · Why a closed outline can develop a gap

**[Upstream PR #3224](https://github.com/Turfjs/turf/pull/3224)** · [Patch and regression tests](https://github.com/Turfjs/turf/pull/3224/files) · [Workspace test run](https://github.com/kfir-contributes/turf/actions/runs/49065391537)

![The original rectangle has a gap. Copying the first endpoint produces a slanted side. The patch joins the shifted edges at the correct corner.](offset.svg)

Start with a four-by-three rectangle. Its first and last coordinates are both `[0, 0]`. Offset every edge outward by one degree in Turf’s planar coordinate system.

The bottom edge moves to `y = −1` and the left edge moves to `x = −1`. Their intersection is `[−1, −1]`. The [original implementation](https://github.com/Turfjs/turf/blob/a7d3727b49d8cdb9d0ad87fb66dcab6f66abfa12/packages/turf-line-offset/index.ts#L74-L120) joined consecutive segments but skipped the join between the last and first. It returned `[0, −1]` and `[−1, 0]` at the two ends. Copying the first point to the end closes the gap but leaves the bottom of the left edge at `x = 0`. The blue dot marks where it should land. The plotted gap is √2 in coordinate units. It measures distance on this grid, independent of any geographic projection.

## What changes in the loop

The [TypeScript patch](https://github.com/kfir-contributes/turf/commit/016eed564eba8c9f10b576472689b97906f09da2) starts a closed line with its final offset edge already available as the incoming segment. The first corner now follows the same intersection rule as every other corner. A copy of that first result closes the output. Open lines keep their two free ends.

The loop also keeps each offset segment intact. If a join trims a short segment exactly to its other endpoint, that segment loses its direction before the next intersection. Computing each join independently fixes this second failure. The loop runs in linear time and keeps only the previous and current segments in addition to the output.

## How to catch a convincing but incomplete fix

A test that checks only whether the first and last coordinates are equal would accept a shortcut that simply connects two incorrect endpoints. The [regression test](https://github.com/kfir-contributes/turf/blob/016eed564eba8c9f10b576472689b97906f09da2/packages/turf-line-offset/test.ts#L51-L90) checks all the corner positions of a concave shape, including an edge exactly as short as the offset.

1. Move the starting point through all six corners. Only the starting position in the result should change.
2. Reverse the path and the sign of the offset together. The same outline should come back in reverse order.
3. Keep an open line as a control. Closing it would be a different bug.

The [verification run](https://github.com/kfir-contributes/turf/actions/runs/49065391537) also samples ellipses with 3 to 27 vertices, checks both directions and compares open components of multi-line inputs with the previous implementation. This change addresses [Turf #1735](https://github.com/Turfjs/turf/issues/1735). It leaves projection, self-intersections and zero-length edges to separate work.

## A check that works without calculating an intersection

Choose four distinct points from a 3 × 3 grid, keeping their order. Try both signs of a one-degree offset. Run each path open and then, where possible, closed. Discard turns where three consecutive points lie on one line. Two parallel lines cannot specify a unique join. Starting corners and traversal directions count separately.

For a source edge `(dx, dy)`, its unit normal on the right is `(dy, −dx) / length`. At **both ends**, project the displacement from the original point onto that normal. It should equal the requested signed distance. At each interior corner, the two incident edges impose two independent conditions on the same point. At an open end the displacement along the edge must be zero. At a closed seam the two copies of the joined corner must agree.

| Paths with both offset signs | Original | Copy first point to last | Revised |
| --- | ---: | ---: | ---: |
| Open | 4,656 / 4,896 | — | 4,896 / 4,896 |
| Closed | 0 / 3,744 | 0 / 3,744 | 3,744 / 3,744 |

The [grid check](check-offsets.mjs) accepts a maximum error of `1e-10` degrees. It checks local joins, including those on paths that cross themselves. It makes no claim that the offset produces a simple polygon.

**What can go wrong on an open path.** Offset `[[-4,0],[0,0],[0,1],[4,1]]` by −1 degree. The vertical edge moves to `x = −1`. The first join lands on the other end of that one-unit edge. The old loop then tried to calculate the second join from a segment of length zero and returned `[0,2]`. Keeping the original direction gives `[−1,2]`. The [open-line test](https://github.com/kfir-contributes/turf/commit/556209452942bd59769c543961aca1597477510f) protects both joins and both endpoints.

## Does the starting point matter?

Choose a different vertex as the start of the same outline. The shifted shape should stay fixed. Only the order of its coordinates should change. A [second check](check-offsets.mjs) tries every starting position on 4,096 generated outlines with three to thirteen vertices. The generator uses seed 1735 and alternates the sign of the distance. No samples are discarded.

For a reference corner, take the unit vectors **u** and **v** pointing to the right of the two incident edges. A displacement along their sum has the same projection on each. The displacement that gives both projections the requested distance *d* is

```text
d × (u + v) / (1 + dot(u, v))
```

Dotting this expression with either unit vector cancels the denominator. The original check used this expression as a reference. The latest revision uses equivalent geometry for shallow turns, so the split-side experiment below also checks against angles. At a free endpoint, use the same normal twice.

- Both builds matched the open controls. Only the patch matched all 4,096 closed outlines. The original matched none of them.
- Moving the start to any of the other **28,594 positions** preserved every coordinate after reordering.
- Reversing a ring and negating the distance gave the same points in reverse. Rotating, translating and scaling the input and scaling the distance also preserved the result after applying the same transformation.

The allowed Euclidean error is `1e-9` degrees in the coordinate plane. The largest observed error on these checks was below `2e-11` degrees. The test covers local planar joins. A zero-length edge has no unit normal, and an exact reversal makes the denominator zero. Neither case occurs in this sample.

## Can the right distance hide a wrong point?

Open **Turf → Split side** in the [offline viewer](lab/README.md). The first patch closes the tilted rectangle. Every shifted side is one degree from its source. Yet the red point overshoots the corner. Reverse the path and watch it move again.

A location on a straight side needs two checks. It must move the right distance **across** the side and stay fixed **along** it. Every point on a parallel line passes the first check. That includes points well beyond the intended segment.

The [regression test](https://github.com/kfir-contributes/turf/commit/389ac9c8fa9824693b716ba740074bbe6c8fce53) uses a triangle. Its first point, `[1,1]`, sits between `[0,0]` and `[4,4]`. A one-degree shift to the right adds `[1/√2, −1/√2]`. The two shifted endpoints differ by about `1.1 × 10⁻¹⁶` degrees. Intersecting the nearly coincident lines amplifies that rounding error.

| Input and direction | Drift along the side on the first patch | Revised drift |
| --- | ---: | ---: |
| Tilted rectangle | 30.594° | 0.000° |
| Same rectangle reversed | 20.396° | 0.000° |
| Triangle | 1.061° | 0.000° |
| Same triangle reversed | 0.000° | 0.000° |

The [four recorded comparisons](lab/data/split-offsets.json) use the opposite offset sign on reversal to keep the same physical side. In the triangle the first patch places the point at `[0.9571, −0.4571]`. The corrected position is `[1.7071, 0.2929]`. Even the direction of travel affected the old result.

For shallow turns the revised loop uses the sum of the two shifts, following the projection argument above. Call them **a** and **b**. Both have length |d|. The dot product of their sum with either one is `d² + dot(a, b)`. Multiplying their sum by `d² / (d² + dot(a, b))` gives exactly the required projection in real arithmetic. When the two shifts point the same way this just takes their average. For turns of 90° or more the code keeps the existing intersection because the shifts can cancel near a reversal.

The [split-side check](check-straight-offsets.mjs) inserts one point on a rectangle, compares all four existing corners to the unsplit outline, reverses the path and checks the same split on an open line. The expected split comes directly from the chosen edge direction. At five coordinate scales, the first patch missed **7,250 of 131,250** split positions. The revision passed them all at a tolerance of `1e-9` degrees.

For another **20,160 checks**, the script gets the actual directions of the two input edges using `atan2`. It turns the incoming normal through half the turn angle and scales the distance by the reciprocal of the cosine of that half angle. This tests the revision on both sides of 90° without repeating its formula. These are synthetic planar inputs. The counts describe this test set.

## Reproduce the diagram from both builds

Use Git, Node.js 24 and pnpm 12.25.1. Run these commands from an empty directory in a POSIX shell. All three builds use the same unchanged intersection helper. The diagram compares the original and the latest. The split-side test compares the two revisions of the patch.

```sh
git clone --depth 1 https://github.com/kfir-contributes/kfir-contributes.git portfolio
git clone --depth 4 --branch fix/join-closed-line-offsets https://github.com/kfir-contributes/turf.git turf
cd turf
git switch --detach a7d3727b49d8cdb9d0ad87fb66dcab6f66abfa12
pnpm --filter '@turf/line-offset...' install --frozen-lockfile
pnpm --filter @turf/line-offset build
dist=packages/turf-line-offset/dist
cp "$dist/index.js" "$dist/before-1735.mjs"
git switch --detach 556209452942bd59769c543961aca1597477510f
pnpm --filter @turf/line-offset build
cp "$dist/index.js" "$dist/first-join.mjs"
git switch --detach 389ac9c8fa9824693b716ba740074bbe6c8fce53
pnpm --filter @turf/line-offset build
pnpm --filter @turf/line-offset test
node ../portfolio/walkthroughs/check-straight-offsets.mjs "$dist/first-join.mjs" "$dist/index.js"
node ../portfolio/walkthroughs/check-offsets.mjs "$dist/before-1735.mjs" "$dist/index.js"
node ../portfolio/walkthroughs/offset.mjs "$dist/before-1735.mjs" "$dist/index.js"
```

The [script](offset.mjs) checks both builds and the copy shortcut, runs the twelve orientation cases and compares the regenerated SVG with the committed diagram. Pass `--write` to regenerate the illustration.
