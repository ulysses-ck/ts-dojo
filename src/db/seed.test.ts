import { describe, expect, it } from 'vitest'
import exampleExercise from '../../examples/exercise.example.json'
import { parseExercise } from '../lib/parse-exercise'
import { executeSolution } from '../lib/run-tests'
import { SEED_FINGERPRINT, seedExercises } from './seed'

describe('seed exercises', () => {
  it('loads the JSON files shipped in exercises/', () => {
    expect(seedExercises.length).toBeGreaterThan(0)
    expect(SEED_FINGERPRINT).toMatch(/^[a-z0-9]+$/)
  })

  it('uses unique ids', () => {
    const ids = seedExercises.map((exercise) => exercise.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  for (const exercise of seedExercises) {
    describe(exercise.id, () => {
      it('ships a solution and tests', () => {
        expect(exercise.solution?.trim()).toBeTruthy()
        expect(exercise.tests.length).toBeGreaterThan(0)
      })

      it('the solution passes every test', async () => {
        const result = await executeSolution({
          code: exercise.solution ?? '',
          entry: exercise.entry,
          tests: exercise.tests,
        })

        expect(result.kind).toBe('ok')
        expect(result.cases.filter((test) => test.status !== 'pass')).toEqual([])
        expect(result.cases).toHaveLength(exercise.tests.length)
      }, 10_000)

      it('the starter does not solve the exercise', async () => {
        const result = await executeSolution({
          code: exercise.starter,
          entry: exercise.entry,
          tests: exercise.tests,
        })

        const passed = result.cases.filter((test) => test.status === 'pass').length
        expect(passed).toBeLessThan(exercise.tests.length)
      }, 10_000)
    })
  }
})

describe('documented example', () => {
  it('is a valid exercise and its solution passes', async () => {
    const exercise = parseExercise(exampleExercise)
    const result = await executeSolution({
      code: exercise.solution ?? '',
      entry: exercise.entry,
      tests: exercise.tests,
    })

    expect(result.kind).toBe('ok')
    expect(result.cases.every((test) => test.status === 'pass')).toBe(true)
  }, 10_000)
})
