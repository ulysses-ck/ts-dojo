import { t } from 'elysia'

/** Same bounds as the run endpoint: a submission is a run that gets stored. */
export const submissionBodySchema = t.Object({
  code: t.String({ minLength: 1, maxLength: 100_000 }),
  challenge: t.Optional(
    t.Boolean({ description: 'Hide test details until every case passes.' }),
  ),
})
