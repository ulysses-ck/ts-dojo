import { Elysia, t } from 'elysia'
import { parseExercise } from '@ts-dojo/shared'
import type { ExerciseCategory, ExerciseRecord } from '@ts-dojo/shared'
import {
  createExercise,
  deleteExercise,
  getExerciseDetail,
  getExerciseRecord,
  listExerciseSummaries,
  updateExercise,
} from '../db/exercises'
import { badRequest, forbidden, notFound } from '../errors'
import { SUPPORTED_LANGUAGES } from '../runner/languages'
import { runExercise } from '../runner/run-exercise'
import {
  detailQuerySchema,
  exerciseBodySchema,
  idParamsSchema,
  runBodySchema,
} from '../schemas/exercise'
import { importExercises } from '../services/bulk-exercises'
import { applyChallenge } from '../services/challenge'
import { readExerciseGuide } from '../services/exercise-guide'
import { parseExerciseUpdate } from '../services/exercise-update'
import { validateExercise } from '../services/validate-exercise'

export const exerciseRoutes = new Elysia({ prefix: '/api' })
  .get('/exercises', () => listExerciseSummaries(), {
    detail: {
      tags: ['exercises'],
      summary: 'List exercises',
      description: 'Returns the catalog without tests or reference solutions.',
    },
  })
  .get(
    '/exercise-guide',
    async () => {
      try {
        return new Response(await readExerciseGuide(), {
          headers: { 'content-type': 'text/markdown; charset=utf-8' },
        })
      } catch {
        throw notFound('The exercise guide is not available.')
      }
    },
    {
      detail: {
        tags: ['exercises'],
        summary: 'Get the agent exercise guide',
        description: 'Returns the canonical Markdown guide for authoring exercise JSON.',
      },
    },
  )
  .get(
    '/exercises/:id',
    async ({ params, query }) => {
      const exercise = await getExerciseDetail(params.id)
      if (!exercise) throw notFound(`The exercise "${params.id}" does not exist.`)

      if (!query.challenge) return exercise

      const { solution: _solution, ...detail } = exercise
      return detail
    },
    {
      params: idParamsSchema,
      query: detailQuerySchema,
      detail: {
        tags: ['exercises'],
        summary: 'Get an exercise',
        description:
          'Returns the statement, starter code and hints. Tests stay on the server. With challenge=true the reference solution is omitted.',
      },
    },
  )
  .post(
    '/exercises/bulk',
    async ({ body }) =>
      importExercises(body, {
        hasExercise: async (id) => Boolean(await getExerciseRecord(id)),
        validate: validateExercise,
        create: async (exercise) =>
          summarize(await createExercise({ ...exercise, origin: 'custom' })),
      }),
    {
      // The service validates the payload shape so empty, oversized and
      // malformed batches get a specific message instead of a generic
      // validation error.
      body: t.Unknown(),
      detail: {
        tags: ['exercises'],
        summary: 'Create exercises in bulk',
        description:
          'Accepts 1–100 exercises as an array or as { "exercises": [...] }. Validates each exercise independently: valid items are created, duplicate ids are skipped, and failures are reported without rolling back the rest.',
      },
    },
  )
  .post(
    '/exercises',
    async ({ body, set }) => {
      const exercise = parseBody(body)
      assertSupportedLanguage(exercise.language)
      await validateExercise(exercise)

      const record = await createExercise({ ...exercise, origin: 'custom' })
      set.status = 201
      return summarize(record)
    },
    {
      body: exerciseBodySchema,
      detail: {
        tags: ['exercises'],
        summary: 'Create an exercise',
        description:
          'Validates the payload, runs the reference solution (must pass every case) and the starter (must fail at least one), then stores it with origin "custom".',
      },
    },
  )
  .put(
    '/exercises/:id',
    async ({ params, body }) => {
      const existing = await getExerciseRecord(params.id)
      if (!existing) throw notFound(`The exercise "${params.id}" does not exist.`)
      if (existing.origin === 'seed') {
        throw forbidden('Seed exercises cannot be edited. Create a custom exercise instead.')
      }

      const exercise = parseBody(body, existing.category)
      if (exercise.id !== params.id) throw badRequest('The "id" field cannot be changed.')
      assertSupportedLanguage(exercise.language)
      await validateExercise(exercise)

      const record = await updateExercise({ ...exercise, origin: 'custom' })
      return summarize(record)
    },
    {
      params: idParamsSchema,
      body: exerciseBodySchema,
      detail: {
        tags: ['exercises'],
        summary: 'Update a custom exercise',
        description: 'Re-validates the exercise with the same ingestion gate as creation.',
      },
    },
  )
  .delete(
    '/exercises/:id',
    async ({ params, set }) => {
      const existing = await getExerciseRecord(params.id)
      if (!existing) throw notFound(`The exercise "${params.id}" does not exist.`)
      if (existing.origin === 'seed') throw forbidden('Seed exercises cannot be deleted.')

      await deleteExercise(params.id)
      set.status = 204
      return new Response(null, { status: 204 })
    },
    {
      params: idParamsSchema,
      detail: {
        tags: ['exercises'],
        summary: 'Delete a custom exercise',
      },
    },
  )
  .post(
    '/exercises/:id/run',
    async ({ params, body }) => {
      const exercise = await getExerciseRecord(params.id)
      if (!exercise) throw notFound(`The exercise "${params.id}" does not exist.`)

      const result = await runExercise(
        { language: exercise.language, entry: exercise.entry, tests: exercise.tests },
        body.code,
      )

      return body.challenge ? applyChallenge(result) : result
    },
    {
      params: idParamsSchema,
      body: runBodySchema,
      detail: {
        tags: ['exercises'],
        summary: 'Run a submission',
        description:
          'Executes submitted code against the stored tests on Piston and returns one result per case. Tests are never sent to the client. With challenge=true, test details are hidden until every case passes.',
      },
    },
  )

function parseBody(body: unknown, defaultCategory?: ExerciseCategory) {
  try {
    return defaultCategory
      ? parseExerciseUpdate(body, defaultCategory)
      : parseExercise(body)
  } catch (error) {
    throw badRequest(
      'The exercise is invalid.',
      [error instanceof Error ? error.message : String(error)],
    )
  }
}

function assertSupportedLanguage(language: string): void {
  if (!SUPPORTED_LANGUAGES.includes(language)) {
    throw badRequest(`The language "${language}" is not supported.`, [
      `Available languages: ${SUPPORTED_LANGUAGES.join(', ')}.`,
    ])
  }
}

function summarize(record: ExerciseRecord) {
  return {
    id: record.id,
    title: record.title,
    level: record.level,
    category: record.category,
    language: record.language,
    tags: record.tags,
    summary: record.summary,
    ...(record.order === undefined ? {} : { order: record.order }),
    origin: record.origin,
    testCount: record.tests.length,
    statement: record.statement,
    entry: record.entry,
    starter: record.starter,
    ...(record.solution === undefined ? {} : { solution: record.solution }),
    hints: record.hints,
    examples: record.examples,
  }
}
