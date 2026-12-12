import assert from 'node:assert/strict';
import {NorthEastCRS, makeLayer, request} from './wms-fixture.mjs';

const layer = makeLayer(NorthEastCRS);
for (const [version, expected] of [['1.1.1', '10,15,25,35'], ['1.3.0', '15,10,35,25']]) {
    const bbox = request(layer, version).get('bbox');
    console.log(`WMS ${version}  bbox=${bbox}  expected=${expected}`);
    assert.equal(bbox, expected);
}
