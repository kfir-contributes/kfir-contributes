import assert from "node:assert/strict";
import { EPSG4326, NorthEastCRS, makeLayer, request } from "../../wms-fixture.mjs";
import rows from "../data/wms.json" with { type: "json" };

class EastNorthCRS extends EPSG4326 {
  static code = "TEST:EN";
  static yx = false;
}

const revision = process.argv[3];
assert.ok(["original", "merged"].includes(revision));
const protocols = ["1.1.1", "1.3.0"];
const systems = [NorthEastCRS, EastNorthCRS, EPSG4326];
assert.equal(rows.length, systems.length);
let checked = 0;
for (const [i, crs] of systems.entries()) {
  const row = rows[i];
  assert.equal(row.code, crs.code);
  for (const uppercase of [false, true]) {
    const layer = makeLayer(crs, uppercase);
    const key = (name) => (uppercase ? name.toUpperCase() : name);
    // Keep one layer through the round trip to catch leaked parameters.
    for (const version of [1, 0, 1]) {
      const params = request(layer, protocols[version]);
      const values = (name) => params.getAll(key(name));
      assert.deepEqual(values("version"), [protocols[version]]);
      assert.deepEqual(values("layers"), ["roads"]);
      assert.deepEqual(values(version ? "crs" : "srs"), [crs.code]);
      assert.deepEqual(values(version ? "srs" : "crs"), []);
      for (const name of params.keys()) assert.equal(name, key(name.toLowerCase()));
      assert.deepEqual(values("bbox"), [row[revision][version]]);
      checked++;
    }
  }
}
console.log(
  revision,
  checked,
  "WMS requests matched, including both key cases and version changes",
);
