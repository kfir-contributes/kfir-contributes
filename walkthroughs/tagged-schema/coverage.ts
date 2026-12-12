type Level = {
  readonly required?: readonly [] | readonly [string, ...string[]];
  readonly properties?: Readonly<Record<string, unknown>>;
};

type TaggedSchema = Level & {
  readonly type: "object";
  readonly discriminator: { readonly propertyName: string };
  readonly oneOf: readonly [Level, ...Level[]];
};

type RequiredKeys<T> = {
  [K in keyof T]-?: {} extends Pick<T, K> ? never : K;
}[keyof T] &
  string;

type RequiredBy<S> = S extends { readonly required: readonly (infer Key)[] } ? Key : never;

type DeclaredBy<S> = S extends { readonly properties: infer Fields } ? keyof Fields : never;

type BranchFor<S extends TaggedSchema, Key extends string, Tag extends string> = Extract<
  S["oneOf"][number],
  { properties: Record<Key, { const: Tag }> }
>;

// Check presence and declaration separately. The parent and branch can share
// these responsibilities in either direction.
type MissingKeys<Tag extends string, Keys extends string, Levels> =
  | `${Tag}: missing from required: ${Exclude<Keys, RequiredBy<Levels>>}`
  | `${Tag}: missing from properties: ${Exclude<Keys, DeclaredBy<Levels>>}`;

type CheckBranch<Member, Tag extends string, Parent, Branch> = [Branch] extends [never]
  ? `${Tag}: missing branch`
  : MissingKeys<Tag, RequiredKeys<Member>, Parent | Branch>;

// Distribute over members before extracting keys. keyof on the entire union
// would hide fields that occur only in a single branch.
type CheckMember<Member, S extends TaggedSchema, Key extends string> =
  Member extends Record<Key, infer Tag extends string>
    ? string extends Tag
      ? "Expected a literal discriminator"
      : CheckBranch<Member, Tag, S, BranchFor<S, Key, Tag>>
    : "Expected a required string discriminator";

/**
 * Report uncovered required keys for a finite union with one literal string tag
 * per member. This checks key coverage only, not the meaning of field schemas.
 */
export type CoverageGaps<Model, S extends TaggedSchema> = CheckMember<
  Model,
  S,
  S["discriminator"]["propertyName"]
>;
