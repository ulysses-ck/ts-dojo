import { t } from 'elysia'

/** Same bounds as the run endpoint: a submission is a run that gets stored. */
export const submissionBodySchema = t.Object({
  code: t.String({ minLength: 1, maxLength: 100_000 }),
  challenge: t.Optional(
    t.Boolean({ description: 'Hide test details until every case passes.' }),
  ),
})

/**
 * Query parameters arrive as strings. The route parses and range-checks them,
 * so the schema only rejects values that cannot be non-negative integers.
 */
export const submissionListQuerySchema = t.Object({
  limit: t.Optional(
    t.String({
      pattern: '^[0-9]+$',
      description: 'Page size, 1–200. Defaults to 50.',
    }),
  ),
  offset: t.Optional(
    t.String({
      pattern: '^[0-9]+$',
      description: 'Number of submissions to skip. Defaults to 0.',
    }),
  ),
})
