import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { parseExercise } from '@ts-dojo/shared'
import type { Exercise, RunResult, TestCase } from '@ts-dojo/shared'
import { transpileTypeScript } from '../runner/transpile'
import { buildProgram, RESULT_MARKER } from './program'

const EXERCISES_DIRECTORY = fileURLToPath(new URL('../../../../exercises/', import.meta.url))
const EXAMPLE_PATH = fileURLToPath(new URL('../../../../examples/exercise.example.json', import.meta.url))

type Submission = { compileError: string } | { result: RunResult }

function runSubmission(code: string, entry: string, tests: TestCase[]): Submission {
  const transpiled = transpileTypeScript(code)
  if (!transpiled.ok) return { compileError: transpiled.error }

  const program = buildProgram({ code: transpiled.code, entry, tests })
  const stdout = execFileSync(process.execPath, ['-e', program], {
    encoding: 'utf8',
    timeout: 15_000,
    maxBuffer: 10 * 1024 * 1024,
  })

  const markerIndex = stdout.lastIndexOf(RESULT_MARKER)
  expect(markerIndex).toBeGreaterThan(-1)

  const payload = stdout.slice(markerIndex + RESULT_MARKER.length).split('\n', 1)[0]
  return { result: JSON.parse(payload) as RunResult }
}

function loadExercises(): Exercise[] {
  return readdirSync(EXERCISES_DIRECTORY)
    .filter((file) => file.endsWith('.json'))
    .sort()
    .map((file) =>
      parseExercise(JSON.parse(readFileSync(`${EXERCISES_DIRECTORY}${file}`, 'utf8'))),
    )
}

const exerciseFixtures: Exercise[] = [
  ...loadExercises(),
  parseExercise(JSON.parse(readFileSync(EXAMPLE_PATH, 'utf8'))),
]

describe('harness fixtures', () => {
  it('loads at least one exercise', () => {
    expect(exerciseFixtures.length).toBeGreaterThan(0)
  })

  for (const exercise of exerciseFixtures) {
    describe(exercise.id, () => {
      it('the reference solution passes every case', () => {
        const submission = runSubmission(exercise.solution ?? '', exercise.entry, exercise.tests)

        expect('compileError' in submission).toBe(false)
        if ('result' in submission) {
          expect(submission.result.kind).toBe('ok')
          expect(submission.result.cases.filter((test) => test.status !== 'pass')).toEqual([])
          expect(submission.result.cases).toHaveLength(exercise.tests.length)
        }
      })

      it('the starter does not solve the exercise', () => {
        const submission = runSubmission(exercise.starter, exercise.entry, exercise.tests)
        if ('compileError' in submission) return

        const passed = submission.result.cases.filter((test) => test.status === 'pass').length
        expect(passed).toBeLessThan(exercise.tests.length)
      })
    })
  }
})

describe('harness semantics', () => {
  const code = `export function sum(a: number, b: number): number {\n  return a + b\n}\n`

  it('passes and fails cases by structural equality', () => {
    const submission = runSubmission(code, 'sum', [
      { name: 'adds', args: [2, 3], expected: 5 },
      { name: 'wrong', args: [2, 3], expected: 6 },
    ])

    expect('result' in submission).toBe(true)
    if ('result' in submission) {
      expect(submission.result.cases.map((test) => test.status)).toEqual(['pass', 'fail'])
      expect(submission.result.cases[1]?.received).toBe('5')
      expect(submission.result.cases[1]?.expected).toBe('6')
    }
  })

  it('compares objects regardless of key order', () => {
    const submission = runSubmission(
      `export function make(): unknown {\n  return { b: 2, a: 1 }\n}`,
      'make',
      [{ name: 'same shape', args: [], expected: { a: 1, b: 2 } }],
    )

    expect('result' in submission && submission.result.cases[0]?.status).toBe('pass')
  })

  it('treats NaN as equal to NaN', () => {
    const submission = runSubmission(
      `export function make(): unknown {\n  return Number.NaN\n}`,
      'make',
      [
        {
          name: 'NaN',
          args: [],
          run: 'return Number.isNaN(solve())',
          expected: true,
        },
      ],
    )

    expect('result' in submission && submission.result.cases[0]?.status).toBe('pass')
  })

  it('honours expected throws', () => {
    const submission = runSubmission(
      `export function explode(): void {\n  throw new Error('boom: invalid argument')\n}`,
      'explode',
      [
        { name: 'throws expected substring', args: [], throws: 'boom' },
        { name: 'throws wrong message', args: [], throws: 'other' },
        { name: 'any error is accepted', args: [], throws: true },
      ],
    )

    expect('result' in submission).toBe(true)
    if ('result' in submission) {
      expect(submission.result.cases.map((test) => test.status)).toEqual([
        'pass',
        'fail',
        'pass',
      ])
    }
  })

  it('fails a throws case when the function returns', () => {
    const submission = runSubmission(code, 'sum', [
      { name: 'expected to throw', args: [1, 2], throws: true },
    ])

    expect('result' in submission).toBe(true)
    if ('result' in submission) {
      expect(submission.result.cases[0]?.status).toBe('fail')
      expect(submission.result.cases[0]?.message).toContain('expected to throw')
    }
  })

  it('reports a missing export', () => {
    const submission = runSubmission('export const other = 1', 'sum', [
      { name: 'unused', args: [], expected: 1 },
    ])

    expect('result' in submission).toBe(true)
    if ('result' in submission) {
      expect(submission.result.kind).toBe('worker-error')
      expect(submission.result.error).toContain('sum')
    }
  })

  it('supports async run cases and call counting', () => {
    const submission = runSubmission(
      `export function memoize(fn: (n: number) => number): (n: number) => number {
  const cache = new Map<number, number>()
  return (n) => {
    if (!cache.has(n)) cache.set(n, fn(n))
    return cache.get(n) as number
  }
}`,
      'memoize',
      [
        {
          name: 'does not repeat calls',
          run: 'let calls = 0\nconst f = memoize((n) => { calls += 1; return n })\nf(1); f(1)\nreturn calls',
          expected: 1,
        },
      ],
    )

    expect('result' in submission && submission.result.cases[0]?.status).toBe('pass')
  })

  it('captures console output separately from results', () => {
    const submission = runSubmission(
      `export function shout(): void {\n  console.log('hello', { a: 1 })\n}`,
      'shout',
      [{ name: 'runs', args: [] }],
    )

    expect('result' in submission).toBe(true)
    if ('result' in submission) {
      expect(submission.result.logs).toEqual(['hello { a: 1 }'])
      expect(submission.result.cases[0]?.status).toBe('pass')
    }
  })

  it('reports syntax errors before executing', () => {
    const submission = runSubmission('export function broken( {', 'broken', [
      { name: 'case', args: [], expected: 1 },
    ])

    expect('compileError' in submission).toBe(true)
    if ('compileError' in submission) {
      expect(submission.compileError).toMatch(/Line 1/)
    }
  })
})
