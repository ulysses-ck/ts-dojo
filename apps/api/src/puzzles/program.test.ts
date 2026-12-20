import { execFileSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import type { PuzzleRuntime } from '@ts-dojo/shared'
import { transpileTypeScript } from '../runner/transpile'
import { PUZZLE_RESULT_MARKER } from './engine'
import { buildPuzzleProgram } from './program'

const runtime: PuzzleRuntime = {
  world: {
    width: 4,
    height: 4,
    start: { x: 0, y: 0, direction: 'east' },
    goal: { x: 2, y: 0 },
    walls: [],
    obstacles: [],
    objects: [{ id: 'key', x: 1, y: 0, required: true }],
  },
  actions: ['move', 'collect'],
  sensors: ['objectHere', 'atGoal'],
  stepLimit: 10,
  rules: {},
}

function runProgram(code: string) {
  const transpiled = transpileTypeScript(code)
  if (!transpiled.ok) throw new Error(transpiled.error)
  const program = buildPuzzleProgram({ runtime, code: transpiled.code })
  const stdout = execFileSync(process.execPath, ['-e', program], { encoding: 'utf8' })
  const index = stdout.lastIndexOf(PUZZLE_RESULT_MARKER)
  return JSON.parse(stdout.slice(index + PUZZLE_RESULT_MARKER.length).split('\n')[0])
}

describe('buildPuzzleProgram', () => {
  it('runs a reference solution and returns an action log', () => {
    const result = runProgram(`export function main() {
      move()
      collect()
      move()
    }`)
    expect(result).toMatchObject({
      kind: 'ok',
      actions: ['move', 'collect', 'move'],
      stop: 'completed',
    })
  })

  it('returns a runtime error for a thrown error and a missing main', () => {
    expect(runProgram(`export function main() { throw new Error('boom') }`)).toMatchObject({
      kind: 'ok',
      stop: 'runtime-error',
    })
    expect(runProgram(`export const nope = 1`)).toMatchObject({
      kind: 'ok',
      stop: 'runtime-error',
    })
  })

  it('does not require the shared package at runtime', () => {
    const program = buildPuzzleProgram({ runtime, code: '' })
    expect(program).not.toContain('require("@ts-dojo/shared")')
  })
})
