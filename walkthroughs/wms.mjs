import assert from 'node:assert/strict';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

if (!process.argv[2]) throw new Error('Pass the path to a Leaflet checkout.');
const source = pathToFileURL(path.resolve(process.argv[2], 'src') + path.sep);

// Provide the browser globals used during module initialization.
globalThis.window = {devicePixelRatio: 1, screen: {}};
globalThis.document = {
    baseURI: 'https://example.invalid/',
    documentElement: {style: {}},
    createElement: () => ({style: {}})
};

const {WMSTileLayer} = await import(new URL('layer/tile/WMSTileLayer.js', source));
const {EPSG4326} = await import(new URL('geo/crs/EPSG4326.js', source));
const {LatLng} = await import(new URL('geo/LatLng.js', source));

class NorthEastCRS extends EPSG4326 {
    static code = 'TEST:NE';
    static yx = true;
}

const layer = new WMSTileLayer('/wms', {layers: 'roads'});
// Supply a CRS and two tile corners without constructing a browser map.
layer._crs = NorthEastCRS;
layer._tileCoordsToNwSe = () => [new LatLng(35, 10), new LatLng(15, 25)];

for (const [version, expected] of [['1.1.1', '10,15,25,35'], ['1.3.0', '15,10,35,25']]) {
    layer.setParams({version}, true);
    const url = new URL(layer.getTileUrl({x: 0, y: 0, z: 0}));
    const bbox = url.searchParams.get('bbox');
    console.log(`WMS ${version}  bbox=${bbox}  expected=${expected}`);
    assert.equal(bbox, expected);
}
