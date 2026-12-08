import { Elysia } from 'elysia'
import { countPuzzleChecks, parsePuzzle } from '@ts-dojo/shared'
import type { Puzzle } from '@ts-dojo/shared'
import {
  createPuzzle,
  deletePuzzle,
  getPuzzleDetail,
  getPuzzleRecord,
  listPuzzleSummaries,
  updatePuzzle,
} from '../db/puzzles'
import { createSubmission } from '../db/submissions'
import { badRequest, forbidden, notFound } from '../errors'
import { runPuzzle } from '../puzzles/run-puzzle'
import { validatePuzzle } from '../puzzles/validate-puzzle'
import { SUPPORTED_LANGUAGES } from '../runner/languages'
import { idParamsSchema } from '../schemas/exercise'
import { puzzleBodySchema, puzzleRunBodySchema } from '../schemas/puzzle'
import {
  submissionBodySchema,
  submissionListQuerySchema,
} from '../schemas/submission'
import { readPuzzleGuide } from '../services/puzzle-guide'
import { buildSubmissionRecord } from '../services/submissions'
import {
  clearSubmissionHistory,
  readSubmissionPage,
} from '../services/submissions-history'

export const puzzleRoutes = new Elysia({ prefix: '/api' })
  .get('/puzzles', () => listPuzzleSummaries(), {
    detail: {
      tags: ['puzzles'],
      summary: 'List puzzles',
      description: 'Returns the catalog without worlds, solutions or programs.',
    },
  })
  .get(
    '/puzzle-guide',
    async () => {
      try {
        return new Response(await readPuzzleGuide(), {
          headers: { 'content-type': 'text/markdown; charset=utf-8' },
        })
      } catch {
        throw notFound('The puzzle guide is not available.')
      }
    },
    {
      detail: {
        tags: ['puzzles'],
        summary: 'Get the agent puzzle guide',
        description: 'Returns the canonical Markdown guide for authoring puzzle JSON.',
      },
    },
  )
  .get(
    '/puzzles/:id',
    async ({ params }) => {
      const puzzle = await getPuzzleDetail(params.id)
      if (!puzzle) throw notFound(`The puzzle "${params.id}" does not exist.`)
      return puzzle
    },
    {
      params: idParamsSchema,
      detail: {
        tags: ['puzzles'],
        summary: 'Get a puzzle',
        description: 'Returns the statement, starter code, hints, world and reference solution.',
      },
    },
  )
  .post(
    '/puzzles',
    async ({ body, set }) => {
      const puzzle = parseBody(body)
      assertSupportedLanguage(puzzle.language)
      await validatePuzzle(puzzle)

      const record = await createPuzzle({ ...puzzle, origin: 'custom' })
      set.status = 201
      return requireDetail(record.id)
    },
    {
      body: puzzleBodySchema,
      detail: {
        tags: ['puzzles'],
        summary: 'Create a puzzle',
        description:
          'Validates the payload, runs the reference solution (must pass every check) and the starter (must fail at least one) on Piston, then stores it with origin "custom".',
      },
    },
  )
  .put(
    '/puzzles/:id',
    async ({ params, body }) => {
      const existing = await getPuzzleRecord(params.id)
      if (!existing) throw notFound(`The puzzle "${params.id}" does not exist.`)
      if (existing.origin === 'seed') {
        throw forbidden('Seed puzzles cannot be edited. Create a custom puzzle instead.')
      }

      const puzzle = parseBody(body)
      if (puzzle.id !== params.id) throw badRequest('The "id" field cannot be changed.')
      assertSupportedLanguage(puzzle.language)
      await validatePuzzle(puzzle)

      const record = await updatePuzzle({ ...puzzle, origin: 'custom' })
      return requireDetail(record.id)
    },
    {
      params: idParamsSchema,
      body: puzzleBodySchema,
      detail: {
        tags: ['puzzles'],
        summary: 'Update a custom puzzle',
        description: 'Re-validates the puzzle with the same ingestion gate as creation.',
      },
    },
  )
  .delete(
    '/puzzles/:id',
    async ({ params }) => {
      const existing = await getPuzzleRecord(params.id)
      if (!existing) throw notFound(`The puzzle "${params.id}" does not exist.`)
      if (existing.origin === 'seed') throw forbidden('Seed puzzles cannot be deleted.')

      await deletePuzzle(params.id)
      return new Response(null, { status: 204 })
    },
    {
      params: idParamsSchema,
      detail: {
        tags: ['puzzles'],
        summary: 'Delete a custom puzzle',
        description:
          'Deletes the puzzle and its submissions in one transaction. Seed puzzles are rejected.',
      },
    },
  )
  .post(
    '/puzzles/:id/run',
    async ({ params, body }) => {
      const puzzle = await getPuzzleRecord(params.id)
      if (!puzzle) throw notFound(`The puzzle "${params.id}" does not exist.`)
      return runPuzzle(puzzle, body.code)
    },
    {
      params: idParamsSchema,
      body: puzzleRunBodySchema,
      detail: {
        tags: ['puzzles'],
        summary: 'Run a puzzle program',
        description:
          'Executes the program on Piston, replays its action log with the shared engine and returns the authoritative trace and checks.',
      },
    },
  )
  .post(
    '/puzzles/:id/submissions',
    async ({ params, body, set }) => {
      const puzzle = await getPuzzleRecord(params.id)
      if (!puzzle) throw notFound(`The puzzle "${params.id}" does not exist.`)

      const result = await runPuzzle(puzzle, body.code)
      const submission = await createSubmission(
        buildSubmissionRecord({
          targetKind: 'puzzle',
          targetId: puzzle.id,
          language: puzzle.language,
          code: body.code,
          challenge: false,
          testCount: countPuzzleChecks(puzzle),
          result,
          metrics: null,
        }),
      )

      set.status = 201
      return { submission, trace: result.trace }
    },
    {
      params: idParamsSchema,
      body: submissionBodySchema,
      detail: {
        tags: ['puzzles'],
        summary: 'Submit a puzzle program',
        description:
          'Runs the program, replays the trace and persists the result with the generic submission contract. Puzzle submissions always store metrics null and challenge false.',
      },
    },
  )
  .get(
    '/puzzles/:id/submissions',
    async ({ params, query }) => {
      const puzzle = await getPuzzleRecord(params.id)
      if (!puzzle) throw notFound(`The puzzle "${params.id}" does not exist.`)

      return readSubmissionPage('puzzle', params.id, query)
    },
    {
      params: idParamsSchema,
      query: submissionListQuerySchema,
      detail: {
        tags: ['puzzles'],
        summary: 'List a puzzle submission history',
        description:
          'Returns submission summaries newest first. Supports limit (1–200, default 50) and offset (default 0).',
      },
    },
  )
  .delete(
    '/puzzles/:id/submissions',
    async ({ params }) => {
      const puzzle = await getPuzzleRecord(params.id)
      if (!puzzle) throw notFound(`The puzzle "${params.id}" does not exist.`)

      await clearSubmissionHistory('puzzle', params.id)
      return new Response(null, { status: 204 })
    },
    {
      params: idParamsSchema,
      detail: {
        tags: ['puzzles'],
        summary: 'Clear a puzzle submission history',
        description:
          'Deletes every submission for the puzzle. The draft, solved state and progress are client-side and are not touched. Idempotent.',
      },
    },
  )

function parseBody(body: unknown): Puzzle {
  try {
    return parsePuzzle(body)
  } catch (error) {
    throw badRequest('The puzzle is invalid.', [
      error instanceof Error ? error.message : String(error),
    ])
  }
}

function assertSupportedLanguage(language: string): void {
  if (!SUPPORTED_LANGUAGES.includes(language)) {
    throw badRequest(`The language "${language}" is not supported.`, [
      `Available languages: ${SUPPORTED_LANGUAGES.join(', ')}.`,
    ])
  }
}

async function requireDetail(id: string) {
  const detail = await getPuzzleDetail(id)
  if (!detail) throw notFound(`The puzzle "${id}" does not exist.`)
  return detail
}
