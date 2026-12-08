import { Elysia } from 'elysia'
import { getExerciseRecord } from '../db/exercises'
import { createSubmission, getSubmission } from '../db/submissions'
import { notFound } from '../errors'
import { runExercise } from '../runner/run-exercise'
import { idParamsSchema } from '../schemas/exercise'
import {
  submissionBodySchema,
  submissionListQuerySchema,
} from '../schemas/submission'
import { applyChallenge } from '../services/challenge'
import {
  analyzeSubmission,
  buildSubmissionRecord,
} from '../services/submissions'
import {
  clearSubmissionHistory,
  readSubmissionPage,
} from '../services/submissions-history'

export const submissionRoutes = new Elysia({ prefix: '/api' })
  .post(
    '/exercises/:id/submissions',
    async ({ params, body, set }) => {
      const exercise = await getExerciseRecord(params.id)
      if (!exercise) throw notFound(`The exercise "${params.id}" does not exist.`)

      const raw = await runExercise(
        {
          language: exercise.language,
          entry: exercise.entry,
          tests: exercise.tests,
        },
        body.code,
      )
      const result = body.challenge ? applyChallenge(raw) : raw
      const metrics =
        result.kind === 'ok'
          ? analyzeSubmission(exercise.language, body.code)
          : null

      const saved = await createSubmission(
        buildSubmissionRecord({
          targetKind: 'exercise',
          targetId: exercise.id,
          language: exercise.language,
          code: body.code,
          challenge: Boolean(body.challenge),
          testCount: exercise.tests.length,
          result,
          metrics,
        }),
      )

      set.status = 201
      return saved
    },
    {
      params: idParamsSchema,
      body: submissionBodySchema,
      detail: {
        tags: ['submissions'],
        summary: 'Submit an exercise solution',
        description:
          'Runs the submitted code against the stored tests and persists the result. Unlike a run, a submission is kept in history with its code, cases, duration, language and metrics. With challenge=true, test details are hidden until every case passes.',
      },
    },
  )
  .get(
    '/exercises/:id/submissions',
    async ({ params, query }) => {
      const exercise = await getExerciseRecord(params.id)
      if (!exercise) throw notFound(`The exercise "${params.id}" does not exist.`)

      return readSubmissionPage('exercise', params.id, query)
    },
    {
      params: idParamsSchema,
      query: submissionListQuerySchema,
      detail: {
        tags: ['submissions'],
        summary: 'List an exercise submission history',
        description:
          'Returns submission summaries newest first. Supports limit (1–200, default 50) and offset (default 0).',
      },
    },
  )
  .delete(
    '/exercises/:id/submissions',
    async ({ params, set }) => {
      const exercise = await getExerciseRecord(params.id)
      if (!exercise) throw notFound(`The exercise "${params.id}" does not exist.`)

      await clearSubmissionHistory('exercise', params.id)
      set.status = 204
      return new Response(null, { status: 204 })
    },
    {
      params: idParamsSchema,
      detail: {
        tags: ['submissions'],
        summary: 'Clear an exercise submission history',
        description:
          'Deletes every submission for the exercise. The draft, solved state and challenge flag are client-side and are not touched. Idempotent.',
      },
    },
  )
  .get(
    '/submissions/:id',
    async ({ params }) => {
      const submission = await getSubmission(params.id)
      if (!submission) {
        throw notFound(`The submission "${params.id}" does not exist.`)
      }
      return submission
    },
    {
      params: idParamsSchema,
      detail: {
        tags: ['submissions'],
        summary: 'Get a submission',
        description:
          'Returns the stored code, cases, duration, language and metrics for one submission.',
      },
    },
  )
