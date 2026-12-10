import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Puzzle, PuzzleRunResult } from '@ts-dojo/shared'

const mocks = vi.hoisted(() => ({ runPuzzle: vi.fn() }))
vi.mock('./run-puzzle', () => ({ runPuzzle: mocks.runPuzzle }))

import { validatePuzzle } from './validate-puzzle'

const puzzle = {
  id: 'demo',
  title: 'Demo',
  level: 'beginner',
  language: 'typescript',
  tags: [],
  summary: '',
  statement: 'Reach the goal.',
  starter: 'export function main() {}',
  solution: 'export function main() { move() }',
  hints: [],
  actions: ['move'],
  sensors: ['atGoal'],
  stepLimit: 10,
  rules: {},
  world: {
    width: 3,
    height: 3,
    start: { x: 0, y: 0, direction: 'east' },
    goal: { x: 2, y: 0 },
    walls: [],
    obstacles: [],
    objects: [],
  },
} as Puzzle

function result(overrides: Partial<PuzzleRunResult>): PuzzleRunResult {
  return {
    kind: 'ok',
    cases: [{ name: 'Reach the goal', status: 'pass', durationMs: 0 }],
    logs: [],
    durationMs: 1,
    trace: [],
    ...overrides,
  }
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('validatePuzzle', () => {
  it('accepts a passing solution and a failing starter', async () => {
    mocks.runPuzzle
      .mockResolvedValueOnce(result({}))
      .mockResolvedValueOnce(result({ cases: [{ name: 'Reach the goal', status: 'fail', durationMs: 0 }] }))
    await expect(validatePuzzle(puzzle)).resolves.toBeUndefined()
  })

  it('rejects a solution that does not pass every check', async () => {
    mocks.runPuzzle.mockResolvedValueOnce(
      result({ cases: [{ name: 'Reach the goal', status: 'fail', durationMs: 0 }] }),
    )
    await expect(validatePuzzle(puzzle)).rejects.toMatchObject({ status: 400 })
  })

  it('rejects a solution that cannot run', async () => {
    mocks.runPuzzle.mockResolvedValueOnce(result({ kind: 'timeout', cases: [] }))
    await expect(validatePuzzle(puzzle)).rejects.toMatchObject({ status: 400 })
  })

  it('rejects a starter that already passes', async () => {
    mocks.runPuzzle
      .mockResolvedValueOnce(result({}))
      .mockResolvedValueOnce(result({}))
    await expect(validatePuzzle(puzzle)).rejects.toMatchObject({ status: 400 })
  })

  it('accepts a starter that errors or times out', async () => {
    mocks.runPuzzle
      .mockResolvedValueOnce(result({}))
      .mockResolvedValueOnce(result({ kind: 'compile-error', cases: [] }))
    await expect(validatePuzzle(puzzle)).resolves.toBeUndefined()
  })
})
