import { Elysia } from 'elysia'
import { getExerciseRecord } from '../db/exercises'
import { createSubmission } from '../db/submissions'
import { notFound } from '../errors'
import { runExercise } from '../runner/run-exercise'
import { idParamsSchema } from '../schemas/exercise'
import { submissionBodySchema } from '../schemas/submission'
import { applyChallenge } from '../services/challenge'
import {
  analyzeSubmission,
  buildSubmissionRecord,
} from '../services/submissions'

export const submissionRoutes = new Elysia({ prefix: '/api' }).post(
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
