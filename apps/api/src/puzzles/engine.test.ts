import { describe, expect, it } from 'vitest'
import type { PuzzleRuntime } from '@ts-dojo/shared'
import { transpileTypeScript } from '../runner/transpile'
import { replayPuzzle, runPuzzleProgram } from './engine'

/**
 * The sandbox receives transpiled CommonJS, so the engine tests compile the
 * learner snippets the same way `runPuzzle` and `buildPuzzleProgram` do.
 */
function compile(source: string): string {
  const transpiled = transpileTypeScript(source)
  if (!transpiled.ok) throw new Error(transpiled.error)
  return transpiled.code
}

function runtime(overrides: Partial<PuzzleRuntime> = {}): PuzzleRuntime {
  return {
    world: {
      width: 5,
      height: 5,
      start: { x: 0, y: 0, direction: 'east' },
      goal: { x: 4, y: 4 },
      walls: [{ x: 2, y: 2 }],
      obstacles: [{ x: 1, y: 1 }],
      objects: [{ id: 'key', x: 1, y: 0, required: true }],
    },
    actions: ['move', 'turnLeft', 'turnRight', 'collect', 'wait'],
    sensors: ['wallAhead', 'objectHere', 'atGoal', 'position', 'direction', 'stepsLeft'],
    stepLimit: 20,
    rules: {},
    ...overrides,
  }
}

describe('runPuzzleProgram', () => {
  it('runs actions and records one log entry per action', async () => {
    const result = await runPuzzleProgram({
      runtime: runtime(),
      code: compile(`export function main() { move(); collect(); turnRight(); wait() }`),
    })
    expect(result.kind).toBe('ok')
    expect(result.actions).toEqual(['move', 'collect', 'turnRight', 'wait'])
    expect(result.stop).toBe('completed')
  })

  it('returns sensors without consuming steps', async () => {
    const result = await runPuzzleProgram({
      runtime: runtime(),
      code: compile(`export function main() {
        const before = stepsLeft()
        const here = objectHere()
        const dir = direction()
        const pos = position()
        if (before !== 20 || here !== null || dir !== 'east' || pos.x !== 0) throw new Error('bad sensors')
      }`),
    })
    expect(result.kind).toBe('ok')
    expect(result.actions).toEqual([])
  })

  it('marks a blocked move at an obstacle, a wall and the grid edge', async () => {
    const input = runtime({
      world: {
        ...runtime().world,
        walls: [{ x: 3, y: 0 }],
      },
    })
    const result = await runPuzzleProgram({
      runtime: input,
      code: compile(`export function main() {
        move()
        turnRight()
        move()
        turnLeft()
        move()
        move()
        turnLeft()
        move()
      }`),
    })
    expect(result.actions).toHaveLength(8)
    const { trace } = replayPuzzle(input, result.actions, result.stop)
    expect(trace[0]).toMatchObject({ x: 1, y: 0 })
    expect(trace[2]).toMatchObject({ x: 1, y: 0, blocked: true })
    expect(trace[5]).toMatchObject({ x: 2, y: 0, blocked: true })
    expect(trace[7]).toMatchObject({ x: 2, y: 0, blocked: true })
  })

  it('stops at the step limit and records step-limit even when caught', async () => {
    const result = await runPuzzleProgram({
      runtime: runtime({ stepLimit: 2 }),
      code: compile(`export function main() {
        move()
        move()
        try { move() } catch {}
        move()
      }`),
    })
    expect(result.actions).toHaveLength(2)
    expect(result.stop).toBe('step-limit')
  })

  it('reports a missing main, a thrown error and a disallowed call as runtime errors', async () => {
    const missing = await runPuzzleProgram({
      runtime: runtime(),
      code: compile(`export const nope = 1`),
    })
    expect(missing.stop).toBe('runtime-error')
    expect(missing.error).toContain('main')

    const thrown = await runPuzzleProgram({
      runtime: runtime(),
      code: compile(`export function main() { throw new Error('boom') }`),
    })
    expect(thrown.stop).toBe('runtime-error')
    expect(thrown.error).toContain('boom')

    const disallowed = await runPuzzleProgram({
      runtime: runtime({ actions: ['wait'] }),
      code: compile(`export function main() { move() }`),
    })
    expect(disallowed.stop).toBe('runtime-error')
    expect(disallowed.error).toContain('move')
  })

  it('captures console output and caps it at 200 lines', async () => {
    const result = await runPuzzleProgram({
      runtime: runtime(),
      code: compile(`export function main() { for (let i = 0; i < 205; i += 1) console.log(i) }`),
    })
    expect(result.logs).toHaveLength(200)
    expect(result.logs[0]).toBe('5')
  })
})

describe('replayPuzzle', () => {
  it('builds trace state, collected ids and blocked flags', () => {
    const { trace, checks } = replayPuzzle(
      runtime(),
      ['move', 'collect', 'turnLeft', 'move', 'move'],
      'completed',
    )
    expect(trace).toEqual([
      { index: 0, action: 'move', x: 1, y: 0, direction: 'east' },
      { index: 1, action: 'collect', x: 1, y: 0, direction: 'east', collected: 'key' },
      { index: 2, action: 'turnLeft', x: 1, y: 0, direction: 'north' },
      { index: 3, action: 'move', x: 1, y: 0, direction: 'north', blocked: true },
      { index: 4, action: 'move', x: 1, y: 0, direction: 'north', blocked: true },
    ])
    expect(checks.map((check) => check.name)).toEqual([
      'Reach the goal',
      'Collect key',
      'Finish within 20 steps',
    ])
  })

  it('emits the collision check only when failOnCollision is true', () => {
    const withRule = replayPuzzle(
      runtime({ rules: { failOnCollision: true } }),
      ['move', 'move'],
      'completed',
    )
    expect(withRule.checks.map((check) => check.name)).toContain('Avoid obstacles')

    const withoutRule = replayPuzzle(runtime(), ['move', 'move'], 'completed')
    expect(withoutRule.checks.map((check) => check.name)).not.toContain('Avoid obstacles')
  })

  it('evaluates success checks on a partial run and appends the runtime error case', () => {
    const { checks } = replayPuzzle(runtime(), ['move'], 'runtime-error', 'Error: boom')
    expect(checks.map((check) => check.name)).toEqual([
      'Reach the goal',
      'Collect key',
      'Finish within 20 steps',
      'Program completed',
    ])
    expect(checks.at(-1)).toMatchObject({ status: 'error', message: 'Error: boom' })
  })

  it('rejects an unknown action, an over-limit log and an invalid stop', () => {
    expect(() => replayPuzzle(runtime(), ['fly' as never], 'completed')).toThrow()
    expect(() => replayPuzzle(runtime({ stepLimit: 1 }), ['move', 'move'], 'completed')).toThrow()
    expect(() => replayPuzzle(runtime(), [], 'paused' as never)).toThrow()
  })

  it('rejects an action the puzzle does not allow', () => {
    expect(() => replayPuzzle(runtime({ actions: ['wait'] }), ['move'], 'completed')).toThrow()
  })

  it('produces the same final state as execution', async () => {
    const input = runtime()
    const result = await runPuzzleProgram({
      runtime: input,
      code: compile(`export function main() {
        for (let i = 0; i < 3; i += 1) move()
        turnRight()
        move()
        collect()
      }`),
    })
    const { trace } = replayPuzzle(input, result.actions, result.stop)
    const last = trace.at(-1)!
    expect(last).toMatchObject({ x: 3, y: 1, direction: 'south' })
  })
})
