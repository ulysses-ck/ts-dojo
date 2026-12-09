import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PuzzleRuntime } from '@ts-dojo/shared'
import { PistonError } from '../runner/piston'
import { PUZZLE_RESULT_MARKER } from './engine'

const mocks = vi.hoisted(() => ({ executeInPiston: vi.fn() }))
vi.mock('../runner/piston', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../runner/piston')>()),
  executeInPiston: mocks.executeInPiston,
}))

import { runPuzzle } from './run-puzzle'

const runtime: PuzzleRuntime & { language: string } = {
  language: 'typescript',
  world: {
    width: 4,
    height: 4,
    start: { x: 0, y: 0, direction: 'east' },
    goal: { x: 2, y: 0 },
    walls: [],
    obstacles: [],
    objects: [],
  },
  actions: ['move'],
  sensors: ['atGoal'],
  stepLimit: 10,
  rules: {},
}

function output(payload: unknown, overrides = {}) {
  return {
    stdout: `\n${PUZZLE_RESULT_MARKER}${JSON.stringify(payload)}\n`,
    stderr: '',
    signal: null,
    message: null,
    wallTimeMs: 5,
    ...overrides,
  }
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('runPuzzle', () => {
  it('replays a valid action log', async () => {
    mocks.executeInPiston.mockResolvedValue(
      output({
        kind: 'ok',
        actions: ['move', 'move'],
        logs: ['hello'],
        durationMs: 5,
        stop: 'completed',
      }),
    )
    const result = await runPuzzle(runtime, `export function main() { move(); move() }`)
    expect(result.kind).toBe('ok')
    expect(result.trace).toHaveLength(2)
    expect(result.cases.every((check) => check.status === 'pass')).toBe(true)
    expect(result.logs).toEqual(['hello'])
  })

  it('returns a compile error without calling Piston', async () => {
    const result = await runPuzzle(runtime, `export function main( {`)
    expect(result.kind).toBe('compile-error')
    expect(result.trace).toEqual([])
    expect(mocks.executeInPiston).not.toHaveBeenCalled()
  })

  it('maps a killed execution to timeout', async () => {
    mocks.executeInPiston.mockResolvedValue(
      output(null, {
        stdout: '',
        signal: 'SIGKILL',
        message: 'Time limit exceeded (wall clock)',
        wallTimeMs: 5000,
      }),
    )
    const result = await runPuzzle(runtime, `export function main() { move() }`)
    expect(result.kind).toBe('timeout')
    expect(result.trace).toEqual([])
    expect(result.error).toBe(
      'Your program ran for longer than the time limit, so it was stopped. This usually means a loop never ends — check that every loop can finish.',
    )
  })

  it('returns a worker error for a missing marker or a forged action', async () => {
    mocks.executeInPiston.mockResolvedValueOnce(output(null, { stdout: '' }))
    const missing = await runPuzzle(runtime, `export function main() { move() }`)
    expect(missing.kind).toBe('worker-error')

    mocks.executeInPiston.mockResolvedValueOnce(
      output({
        kind: 'ok',
        actions: ['fly'],
        logs: [],
        durationMs: 1,
        stop: 'completed',
      }),
    )
    const forged = await runPuzzle(runtime, `export function main() { move() }`)
    expect(forged.kind).toBe('worker-error')
    expect(forged.trace).toEqual([])
  })

  it('propagates a PistonError so the route returns 502', async () => {
    mocks.executeInPiston.mockRejectedValue(new PistonError('down'))
    await expect(runPuzzle(runtime, `export function main() { move() }`)).rejects.toBeInstanceOf(
      PistonError,
    )
  })
})
