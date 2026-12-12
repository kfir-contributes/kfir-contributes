import type { CoverageGaps } from "./coverage.ts";

type Event =
  | { event: "read"; path: string; offset?: number }
  | { event: "write"; path: string; bytes: number };

const schema = {
  type: "object",
  discriminator: { propertyName: "event" },
  required: ["event", "path"],
  oneOf: [
    { properties: { event: { const: "read" }, path: { type: "string" } } },
    {
      properties: { event: { const: "write" }, path: { type: "string" } },
      required: ["bytes"],
    },
  ],
} as const;

type Assert<T extends true> = T;
type Equal<A, B> = [A, B] extends [B, A] ? true : false;

// The optional offset needs no entry. Requiring bytes does not check its type.
type WriteOnly = Assert<
  Equal<CoverageGaps<Event, typeof schema>, "write: missing from properties: bytes">
>;

const onlyRead = { ...schema, oneOf: [schema.oneOf[0]] } as const;
type MissingVariant = Assert<
  Equal<CoverageGaps<Event, typeof onlyRead>, "write: missing branch">
>;

type Widened = Assert<
  Equal<CoverageGaps<{ event: string }, typeof schema>, "Expected a literal discriminator">
>;
type OptionalTag = Assert<
  Equal<
    CoverageGaps<{ event?: "read" }, typeof schema>,
    "Expected a required string discriminator"
  >
>;

const dynamic = { ...schema, required: [] as string[] };
// @ts-expect-error A dynamic list cannot show which fields are required.
type DynamicList = CoverageGaps<Event, typeof dynamic>;
