import { t } from 'elysia'

/**
 * Request schema for exercise ingestion. It mirrors `parseExercise` closely
 * enough to document the payload in OpenAPI; the parser remains the single
 * source of truth for normalization and cross-field rules.
 */
const testCaseSchema = t.Object({
  name: t.String({ minLength: 1, description: 'Short behaviour-oriented name.' }),
  args: t.Optional(
    t.Array(t.Unknown(), { description: 'JSON arguments passed to the exported function.' }),
  ),
  run: t.Optional(
    t.String({ description: 'Async function body with `solve` and the entry name in scope.' }),
  ),
  expected: t.Optional(t.Unknown({ description: 'Structurally compared expected value.' })),
  throws: t.Optional(
    t.Union([t.Literal(true), t.String()], {
      description: 'Expect a throw; a string must appear in the error message.',
    }),
  ),
})

const categorySchema = t.Union([
  t.Literal('control-flow'),
  t.Literal('data-structures'),
  t.Literal('strings'),
  t.Literal('functions'),
  t.Literal('algorithms'),
  t.Literal('math'),
  t.Literal('async'),
  t.Literal('parsing'),
])

const exerciseExampleSchema = t.Object({
  input: t.String({ minLength: 1, description: 'Call or setup shown to the learner.' }),
  output: t.String({ minLength: 1, description: 'Expected result for that input.' }),
})

export const exerciseBodySchema = t.Object({
  id: t.String({
    pattern: '^[a-z0-9][a-z0-9-]*$',
    description: 'Slug used as the primary key and URL segment.',
  }),
  title: t.String({ minLength: 1 }),
  level: t.Optional(t.Union([t.Literal('beginner'), t.Literal('intermediate'), t.Literal('advanced')])),
  category: t.Optional(categorySchema),
  language: t.Optional(
    t.String({ pattern: '^[a-z0-9][a-z0-9-]*$', description: 'Runtime id. Defaults to typescript.' }),
  ),
  tags: t.Optional(t.Array(t.String())),
  summary: t.Optional(t.String()),
  statement: t.String({ minLength: 1, description: 'Markdown statement.' }),
  entry: t.String({
    pattern: '^[A-Za-z_$][A-Za-z0-9_$]*$',
    description: 'Exported function the runner calls.',
  }),
  starter: t.String({ minLength: 1 }),
  solution: t.Optional(t.String({ description: 'Reference solution used by the ingestion gate.' })),
  hints: t.Optional(t.Array(t.String())),
  examples: t.Array(exerciseExampleSchema, {
    minItems: 1,
    maxItems: 10,
    description: 'Worked input/output pairs rendered in the workspace.',
  }),
  tests: t.Array(testCaseSchema, { minItems: 1, maxItems: 100 }),
  order: t.Optional(t.Number()),
})

export type ExerciseBody = typeof exerciseBodySchema.static

export const runBodySchema = t.Object({
  code: t.String({ minLength: 1, maxLength: 100_000 }),
  challenge: t.Optional(
    t.Boolean({ description: 'Hide test details until every case passes.' }),
  ),
})

export const detailQuerySchema = t.Object({
  challenge: t.Optional(
    t.BooleanString({
      description: 'Omit the reference solution so the exercise can be solved blind.',
    }),
  ),
})

export const idParamsSchema = t.Object({ id: t.String({ minLength: 1 }) })
