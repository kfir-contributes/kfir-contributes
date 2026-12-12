import assert from 'node:assert/strict';
import {readFileSync, writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {plotCircles} from './inradius-plot.mjs';

const [, , beforePath, afterPath] = process.argv;
if (!beforePath || !afterPath) throw new Error('Pass the original and revised polylabel modules.');
const {default: before} = await import(pathToFileURL(beforePath));
const {default: after} = await import(pathToFileURL(afterPath));

// Each case supplies both a known optimum and an independent way to check
// the actual clearance at the point returned by the search.
const cases = [
    {
        name: 'rectangle',
        rings: [[[0, 0], [32, 0], [32, 2], [0, 2]]],
        radius: 1,
        clearance: (x, y) => Math.min(x, 32 - x, y, 2 - y),
        shortcut: true
    },
    {
        name: 'right triangle',
        rings: [[[0, 0], [4, 0], [0, 3]]],
        radius: 1,
        clearance: (x, y) => Math.min(x, y, (12 - 3 * x - 4 * y) / 5)
    },
    {
        name: 'square with a hole',
        rings: [
            [[0, 0], [10, 0], [10, 10], [0, 10]],
            [[4, 4], [4, 6], [6, 6], [6, 4]]
        ],
        radius: 4 * (2 - Math.SQRT2),
        clearance(x, y) {
            const dx = Math.max(4 - x, x - 6, 0);
            const dy = Math.max(4 - y, y - 6, 0);
            return Math.min(x, 10 - x, y, 10 - y, Math.hypot(dx, dy));
        }
    },
    {
        name: 'tilted rectangle',
        rings: [[[0, 0], [12, 16], [8, 19], [-4, 3]]],
        radius: 2.5,
        clearance(x, y) {
            const u = (3 * x + 4 * y) / 5;
            const v = (-4 * x + 3 * y) / 5;
            return Math.min(u, 20 - u, v, 5 - v);
        }
    }
];

function measure(search, rings, precision) {
    // The debug API writes the total to the last line group. Keep only that
    // group, even when many successive candidates improve the best distance.
    const log = console.log;
    let last;
    try {
        console.log = message => { last = message; };
        const point = search(rings, precision, true);
        const match = /^num probes: (\d+)\n/.exec(last);
        assert.ok(match, 'Expected a debug probe count');
        return {point, probes: Number(match[1])};
    } finally {
        console.log = log;
    }
}

const results = [];
const examples = [];
for (const shape of cases) {
    for (const precision of [0.1, 0.01, 0.001]) {
        const original = measure(before, structuredClone(shape.rings), precision);
        const revised = measure(after, structuredClone(shape.rings), precision);
        const context = `${shape.name} at precision ${precision}`;
        for (const {point} of [original, revised]) {
            const r = shape.clearance(...point);
            assert.ok(r > 0, `${context}: center outside the usable area`);
            assert.ok(Math.abs(point.distance - r) < 1e-12, `${context}: wrong distance`);
            assert.ok(r <= shape.radius + 1e-12, `${context}: impossible radius`);
            assert.ok(shape.radius - r <= precision + 1e-12, `${context}: missed optimum`);
        }
        if (shape.shortcut) {
            assert.deepEqual(revised.point, Object.assign([16, 1], {distance: 1}));
            assert.deepEqual(revised.point, original.point);
            assert.ok(original.probes > 2);
            assert.equal(revised.probes, 2);
        } else {
            assert.ok(revised.probes > 2, `${context}: unjustified shortcut`);
            assert.deepEqual(revised, original, `${context}: fallback changed`);
        }
        const counts = {before: original.probes, after: revised.probes};
        results.push({shape: shape.name, precision, ...counts});
        if (precision === 0.001) examples.push({shape, point: revised.point, ...counts});
    }
}
console.table(results);

const output = new URL('./inradius.svg', import.meta.url);
const drawing = plotCircles(examples);
if (process.argv.includes('--write')) writeFileSync(output, drawing);
assert.equal(readFileSync(output, 'utf8').replaceAll('\r\n', '\n'), drawing);
