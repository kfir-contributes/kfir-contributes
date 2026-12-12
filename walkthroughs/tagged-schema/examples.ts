import type { JSONSchemaType } from "ajv";
import type { CoverageGaps } from "./coverage.ts";

type Pet = { kind: "cat"; ears: number } | { kind: "fish"; fins: number };
type NamedPet = { kind: "cat"; name: string } | { kind: "fish"; name: string };

const parent = {
  type: "object",
  discriminator: { propertyName: "kind" },
  required: ["kind"],
} as const;

const cat = {
  properties: { kind: { const: "cat" }, ears: { type: "number" } },
  required: ["ears"],
} as const;

const fish = {
  properties: { kind: { const: "fish" }, fins: { type: "number" } },
  required: ["fins"],
} as const;

// All three schemas satisfy Ajv's type. Only the first omits a required field.
export const incomplete = {
  ...parent,
  oneOf: [{ properties: { kind: { const: "cat" } } }, fish],
} as const satisfies JSONSchemaType<Pet>;

export const complete = {
  ...parent,
  oneOf: [cat, fish],
} as const satisfies JSONSchemaType<Pet>;

export const shared = {
  ...parent,
  required: ["kind", "name"],
  properties: { kind: { type: "string" }, name: { type: "string" } },
  oneOf: [
    { properties: { kind: { const: "cat" } } },
    { properties: { kind: { const: "fish" } } },
  ],
} as const satisfies JSONSchemaType<NamedPet>;

type Assert<T extends true> = T;
type Equal<A, B> = [A, B] extends [B, A] ? true : false;

type CatErrors = "cat: missing from required: ears" | "cat: missing from properties: ears";
type MissingEars = Assert<Equal<CoverageGaps<Pet, typeof incomplete>, CatErrors>>;
type AllFields = Assert<Equal<CoverageGaps<Pet, typeof complete>, never>>;
type SharedFields = Assert<Equal<CoverageGaps<NamedPet, typeof shared>, never>>;
