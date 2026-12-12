import assert from "node:assert/strict";
import { resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import Ajv from "ajv";
import ts from "typescript";
import { complete, incomplete, shared } from "./examples.ts";

// A field may be declared at the parent and required lower down, or vice versa.
const ajv = new Ajv({ discriminator: true, strict: true, strictRequired: false });

test("a missing branch field changes what the validator accepts", () => {
  const acceptsIncomplete = ajv.compile(incomplete);
  const acceptsComplete = ajv.compile(complete);
  assert.equal(acceptsIncomplete({ kind: "cat" }), true);
  assert.equal(acceptsComplete({ kind: "cat" }), false);
  assert.equal(acceptsComplete.errors[0].params.missingProperty, "ears");
  assert.equal(acceptsComplete({ kind: "cat", ears: 2 }), true);
  assert.equal(acceptsComplete({ kind: "fish", fins: 3 }), true);
  assert.equal(acceptsComplete({ kind: "fish", ears: 2 }), false);
});

test("shared constraints protect both branches", () => {
  const validate = ajv.compile(shared);
  for (const kind of ["cat", "fish"]) {
    assert.equal(validate({ kind, name: "Sam" }), true);
    assert.equal(validate({ kind }), false);
    assert.equal(validate({ kind, name: 1 }), false);
  }
});

// Each level has two switches. One requires name, the other checks its value.
function makeSchema(mask) {
  function level(index, kind) {
    const bits = mask >> (2 * index);
    const required = kind ? [] : ["kind"];
    const properties = kind ? { kind: { const: kind } } : { kind: { type: "string" } };
    if (bits & 1) required.push("name");
    if (bits & 2) properties.name = { type: "string" };
    return { properties, required };
  }
  return {
    type: "object",
    discriminator: { propertyName: "kind" },
    ...level(0),
    oneOf: [level(1, "cat"), level(2, "fish")],
  };
}

function runtimeGaps(schema) {
  const validate = ajv.compile(schema);
  const gaps = [];
  for (const kind of ["cat", "fish"]) {
    assert.ok(validate({ kind, name: "Sam" }));
    if (validate({ kind })) gaps.push(`${kind}: missing from required: name`);
    if (validate({ kind, name: 42 })) gaps.push(`${kind}: missing from properties: name`);
  }
  return gaps;
}

function typeCheck(source) {
  // Compile one virtual file so each case refers to the real coverage.ts.
  const path = fileURLToPath(new URL("matrix.ts", import.meta.url));
  const options = {
    strict: true,
    exactOptionalPropertyTypes: true,
    noUncheckedIndexedAccess: true,
    noEmit: true,
    types: [],
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    allowImportingTsExtensions: true,
  };
  const host = ts.createCompilerHost(options);
  const read = host.readFile;
  host.readFile = (file) => (resolve(file) === path ? source : read(file));
  const program = ts.createProgram([path], options, host);
  const errors = ts.getPreEmitDiagnostics(program);
  assert.equal(errors.length, 0, ts.formatDiagnosticsWithColorAndContext(errors, host));
}

test("TypeScript and Ajv agree for all 64 placements of the name constraint", () => {
  const lines = [
    'import type { CoverageGaps } from "./coverage.ts";',
    'type Pet = { kind: "cat"; name: string } | { kind: "fish"; name: string };',
    "type Assert<T extends true> = T;",
    "type Equal<A, B> = [A, B] extends [B, A] ? true : false;",
  ];
  let covered = 0;
  for (let mask = 0; mask < 64; mask++) {
    const schema = makeSchema(mask);
    const gaps = runtimeGaps(schema);
    if (!gaps.length) covered++;
    const expected = gaps.map((s) => JSON.stringify(s)).join(" | ") || "never";
    lines.push(
      `const schema${mask} = ${JSON.stringify(schema)} as const;`,
      `type Case${mask} = Assert<Equal<CoverageGaps<Pet, typeof schema${mask}>, ${expected}>>;`,
    );
  }
  assert.equal(covered, 25);
  typeCheck(lines.join("\n"));
});
