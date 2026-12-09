import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ executeInPiston: vi.fn() }))
vi.mock('./piston', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./piston')>()),
  executeInPiston: mocks.executeInPiston,
}))

import { runExercise } from './run-exercise'

const exercise = {
  language: 'typescript',
  entry: 'solution',
  tests: [{ name: 'adds', args: [1, 2], expected: 3 }],
}

function output(overrides = {}) {
  return {
    stdout: '',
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

describe('runExercise', () => {
  it('explains a killed execution in learner terms instead of Piston wording', async () => {
    mocks.executeInPiston.mockResolvedValue(
      output({
        signal: 'SIGKILL',
        message: 'Time limit exceeded (wall clock)',
        wallTimeMs: 5000,
      }),
    )

    const result = await runExercise(exercise, `export function solution(a: number, b: number) { return a + b }`)

    expect(result.kind).toBe('timeout')
    expect(result.error).toBe(
      'Your program ran for longer than the time limit, so it was stopped. This usually means a loop never ends — check that every loop can finish.',
    )
    expect(result.error).not.toContain('Piston')
    expect(result.error).not.toContain('Execution exceeded')
  })
})
