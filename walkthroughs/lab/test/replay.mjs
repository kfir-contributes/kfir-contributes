import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import offsets from "../data/offsets.json" with { type: "json" };
import splits from "../data/split-offsets.json" with { type: "json" };
import steps from "../data/open-offsets.json" with { type: "json" };
import gaps from "../data/schemas.json" with { type: "json" };
import comparison from "../data/comparison.json" with { type: "json" };
import circles from "../data/radii.json" with { type: "json" };

function checkComparison() {
  const { compareNatural } = createRequire(
    new URL("../../natural-order/package.json", import.meta.url),
  )("mathjs");
  // Both natural-sort examples have the same observed six off-diagonal signs.
  for (const values of [comparison.values, [3n, false, 1]]) {
    for (const [i, a] of values.entries()) {
      for (const [j, b] of values.entries()) {
        assert.equal(Math.sign(compareNatural(a, b)), comparison.order[i][j]);
      }
    }
  }
}

function checkSchemas() {
  const Ajv = createRequire(new URL("../../tagged-schema/package.json", import.meta.url))(
    "ajv",
  );
  const ajv = new Ajv({ discriminator: true, strict: true, strictRequired: false });
  for (const [mask, missing] of gaps.entries()) {
    // Bit pairs encode required and properties at the parent, cat and fish.
    function rules(shift, kind) {
      const properties = { kind: kind ? { const: kind } : { type: "string" } };
      const required = kind ? [] : ["kind"];
      if (mask & (1 << shift)) required.push("name");
      if (mask & (2 << shift)) properties.name = { type: "string" };
      return { properties, required };
    }
    const accepts = ajv.compile({
      type: "object",
      discriminator: { propertyName: "kind" },
      ...rules(0),
      oneOf: [rules(2, "cat"), rules(4, "fish")],
    });
    for (const kind of ["cat", "fish"]) {
      assert.equal(accepts({ kind, name: "Sam" }), true);
      assert.equal(accepts({ kind }), missing.includes(kind + ": missing from required: name"));
      assert.equal(
        accepts({ kind, name: 42 }),
        missing.includes(kind + ": missing from properties: name"),
      );
    }
  }
}

async function checkGeometry(project, paths) {
  for (const [index, revision] of ["before", "after"].entries()) {
    const mod = await import(pathToFileURL(paths[index]).href);
    if (project === "turf") {
      for (const record of [...offsets.flat(2), ...steps]) {
        const line = { type: "LineString", coordinates: structuredClone(record.input) };
        const result = mod.lineOffset(line, record.d, { units: "degrees" });
        assert.deepEqual(result.geometry.coordinates, record[revision]);
      }
    } else {
      for (const record of circles) {
        const previous = console.log;
        let last;
        try {
          // The debug API reports probe counts in its final log call.
          console.log = (line) => {
            last = line;
          };
          const point = mod.default(structuredClone(record.rings), record.precision, true);
          assert.deepEqual([...point], record.point);
          assert.ok(Math.abs(point.distance - record.radius) < 1e-12);
          assert.equal(Number(/^num probes: (\d+)\n/.exec(last)?.[1]), record[revision]);
        } finally {
          console.log = previous;
        }
      }
    }
  }
}

const [project, ...paths] = process.argv.slice(2);
if (project === "libraries" && paths.length === 0) {
  checkComparison();
  checkSchemas();
} else if (project === "split" && paths.length === 2) {
  for (const [index, revision] of ["previous", "revised"].entries()) {
    const { lineOffset } = await import(pathToFileURL(paths[index]).href);
    for (const record of splits.flat()) {
      const line = { type: "LineString", coordinates: structuredClone(record.input) };
      const result = lineOffset(line, record.d, { units: "degrees" });
      assert.deepEqual(line.coordinates, record.input);
      assert.deepEqual(result.geometry.coordinates, record[revision]);
    }
  }
} else if (["turf", "polylabel"].includes(project) && paths.length === 2) {
  await checkGeometry(project, paths);
} else
  throw new Error("Pass libraries, or turf/split/polylabel followed by both module paths.");
console.log(project, "matched the recorded results.");
