import { Elysia } from 'elysia'
import { getPuzzleDetail, getPuzzleRecord, listPuzzleSummaries } from '../db/puzzles'
import { notFound } from '../errors'
import { runPuzzle } from '../puzzles/run-puzzle'
import { idParamsSchema } from '../schemas/exercise'
import { puzzleRunBodySchema } from '../schemas/puzzle'
import { readPuzzleGuide } from '../services/puzzle-guide'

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
