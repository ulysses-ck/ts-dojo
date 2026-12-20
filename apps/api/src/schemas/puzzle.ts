import { t } from 'elysia'

/**
 * Request schema for puzzle ingestion. It mirrors `parsePuzzle` closely enough
 * to document the payload in OpenAPI; the parser remains the single source of
 * truth for normalization and cross-field rules.
 */
const levelSchema = t.Union([
  t.Literal('beginner'),
  t.Literal('intermediate'),
  t.Literal('advanced'),
])

const directionSchema = t.Union([
  t.Literal('north'),
  t.Literal('east'),
  t.Literal('south'),
  t.Literal('west'),
])

const actionSchema = t.Union([
  t.Literal('move'),
  t.Literal('turnLeft'),
  t.Literal('turnRight'),
  t.Literal('collect'),
  t.Literal('wait'),
])

const sensorSchema = t.Union([
  t.Literal('wallAhead'),
  t.Literal('objectHere'),
  t.Literal('atGoal'),
  t.Literal('position'),
  t.Literal('direction'),
  t.Literal('stepsLeft'),
])

const pointSchema = t.Object({
  x: t.Integer({ minimum: 0, description: 'Column, 0 on the left.' }),
  y: t.Integer({ minimum: 0, description: 'Row, 0 on the top.' }),
})

const objectSchema = t.Object({
  id: t.String({ pattern: '^[a-z0-9][a-z0-9-]*$' }),
  label: t.Optional(t.String({ description: 'Display label; defaults to the id.' })),
  x: t.Integer({ minimum: 0 }),
  y: t.Integer({ minimum: 0 }),
  required: t.Optional(
    t.Boolean({ description: 'Required objects must be collected; defaults to true.' }),
  ),
})

const worldSchema = t.Object({
  width: t.Integer({ minimum: 2, maximum: 40 }),
  height: t.Integer({ minimum: 2, maximum: 40 }),
  start: t.Object({
    x: t.Integer({ minimum: 0 }),
    y: t.Integer({ minimum: 0 }),
    direction: directionSchema,
  }),
  goal: t.Optional(pointSchema),
  walls: t.Optional(t.Array(pointSchema)),
  obstacles: t.Optional(t.Array(pointSchema)),
  objects: t.Optional(t.Array(objectSchema)),
})

const rulesSchema = t.Object({
  failOnCollision: t.Optional(t.Boolean()),
})

export const puzzleBodySchema = t.Object({
  id: t.String({
    pattern: '^[a-z0-9][a-z0-9-]*$',
    description: 'Slug used as the primary key and URL segment.',
  }),
  title: t.String({ minLength: 1 }),
  level: t.Optional(levelSchema),
  language: t.Optional(
    t.String({ pattern: '^[a-z0-9][a-z0-9-]*$', description: 'Runtime id. Defaults to typescript.' }),
  ),
  tags: t.Optional(t.Array(t.String())),
  summary: t.Optional(t.String()),
  statement: t.String({ minLength: 1, description: 'Markdown statement.' }),
  starter: t.String({ minLength: 1 }),
  solution: t.String({ minLength: 1, description: 'Reference solution used by the ingestion gate.' }),
  hints: t.Optional(t.Array(t.String())),
  actions: t.Array(actionSchema, { minItems: 1 }),
  sensors: t.Array(sensorSchema, { minItems: 1 }),
  stepLimit: t.Integer({ minimum: 1, maximum: 500 }),
  rules: t.Optional(rulesSchema),
  world: worldSchema,
  order: t.Optional(t.Number()),
})

export type PuzzleBody = typeof puzzleBodySchema.static

export const puzzleRunBodySchema = t.Object({
  code: t.String({ minLength: 1, maxLength: 100_000 }),
})
