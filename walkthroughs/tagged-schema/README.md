# Which fields does each branch actually cover?

[Ajv issue #2567](https://github.com/ajv-validator/ajv/issues/2567) · [Upstream design question](https://github.com/ajv-validator/ajv/issues/2567#issuecomment-7600119066) · [TypeScript checker](coverage.ts) · [Runtime comparison](coverage.test.mjs)

This is a standalone experiment with Ajv 8.20.0. It leaves Ajv’s API unchanged.

Suppose a service accepts either of these objects.

```ts
type Pet =
  | { kind: "cat"; ears: number }
  | { kind: "fish"; fins: number };
```

In the [first example](examples.ts), the cat branch checks `kind` but forgets `ears`. The schema still satisfies `JSONSchemaType<Pet>` with strict TypeScript checking. Ajv follows the schema and accepts `{ kind: "cat" }`. A caller expecting a number in `ears` would get `undefined`.

Requiring every branch to describe an entire object would break a useful pattern. A parent can require a shared field like `name` and validate its type once for both branches.

## The key-coverage check

[CoverageGaps](coverage.ts) looks at each union member separately. This matters because `keyof Pet` only contains `kind`. Looking at the union as a whole loses both `ears` and `fins` before the check begins.

The checker finds the branch whose discriminator matches the member’s tag. It then asks two questions about each required key.

1. Does the parent or that branch list the key in `required`?
2. Does the parent or that branch declare it in `properties`?

For a literal schema, the result is a union of diagnostics. An empty result is TypeScript’s `never` type.

```ts
type Problems = CoverageGaps<Pet, typeof incomplete>;
// "cat: missing from required: ears" | "cat: missing from properties: ears"

type ExpectCovered<T extends never> = T;
type Checked = ExpectCovered<CoverageGaps<Pet, typeof complete>>;
```

Changing `complete` to `incomplete` on the last line produces a compiler error. Preserve literal values with `as const`. The [type tests](coverage.test.ts) also cover optional fields, a missing branch and a discriminator named `event`.

## Cross-checking the compiler against real validators

For a shared string field called `name`, the parent and each of the two branches can independently require the field and declare its type. That makes six switches and 64 different schemas.

For every schema, the [test](coverage.test.mjs) runs Ajv on both variants with a valid name, no name, and a numeric name. It converts the observed mistakes into expected diagnostics, then asks the TypeScript compiler to check the exact diagnostic union for every schema in memory.

| Result | Schemas |
| --- | ---: |
| Both branches reject missing and numeric names | 25 |
| At least one branch accepts an invalid example | 39 |
| Disagreements between runtime observations and the type check | 0 |

There is also a counting check. Each rule covers both branches in five ways. If the parent supplies it, all four combinations of branch rules work. Otherwise, both branches must supply it. The two rules are independent, giving 5 × 5 = 25.

## Reproduce

Use Node.js 24 or newer from this directory.

```sh
npm ci --ignore-scripts
npm test
```

The lockfile pins TypeScript 5.3.3. The same static tests and generated comparison also ran locally with TypeScript 5.9.3 and 6.0.3.

## Scope

This checks **key coverage** in literal object schemas with a unique string `const` per branch. A declared property could still have the wrong type or an empty schema. The 64-case experiment always uses a string check when the property is declared. The checker does not follow references or nested composition. For the underlying behavior see [Ajv’s discriminator rules](https://ajv.js.org/json-schema.html#discriminator) and [TypeScript union limitations](https://ajv.js.org/guide/typescript.html#type-safe-unions).
