import { describe, expect, it } from 'vitest'
import type { PuzzleRuntime } from '@ts-dojo/shared'
import { runPuzzleLocally } from './run-local'

const runtime: PuzzleRuntime = {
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

describe('runPuzzleLocally', () => {
  it('returns a replay with trace and checks', () => {
    const result = runPuzzleLocally(runtime, `export function main() { move(); move() }`)
    expect(result.kind).toBe('ok')
    expect(result.trace).toHaveLength(2)
    expect(result.cases.every((check) => check.status === 'pass')).toBe(true)
  })

  it('maps a timeout to kind "timeout"', () => {
    const result = runPuzzleLocally(runtime, `export function main() { while (true) {} }`, {
      timeoutMs: 100,
    })
    expect(result.kind).toBe('timeout')
    expect(result.trace).toEqual([])
  })

  it('maps a syntax error to kind "compile-error"', () => {
    const result = runPuzzleLocally(runtime, `export function main( {`)
    expect(result.kind).toBe('compile-error')
  })
})
