import { describe, expect, it } from 'vitest'
import exampleExercise from '../../../examples/exercise.example.json'
import { DEFAULT_CATEGORY, EXERCISE_CATEGORIES } from './categories'
import { DEFAULT_LANGUAGE, parseExercise } from './parse-exercise'

function baseExercise(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'sample',
    title: 'Sample',
    statement: 'Do the thing.',
    entry: 'sample',
    starter: 'export function sample(): void {}',
    tests: [{ name: 'runs', args: [], expected: undefined }],
    examples: [{ input: 'sample()', output: 'undefined' }],
    ...overrides,
  }
}

describe('parseExercise', () => {
  it('defaults the language to typescript', () => {
    expect(parseExercise(baseExercise()).language).toBe(DEFAULT_LANGUAGE)
  })

  it('keeps an explicit language', () => {
    expect(parseExercise(baseExercise({ language: 'python' })).language).toBe('python')
  })

  it('rejects a language that is not a slug', () => {
    expect(() => parseExercise(baseExercise({ language: 'Type Script' }))).toThrow(/language/)
  })

  it('defaults the level to beginner and the solution to an empty string', () => {
    const exercise = parseExercise(baseExercise())
    expect(exercise.level).toBe('beginner')
    expect(exercise.solution).toBe('')
    expect(exercise.tags).toEqual([])
  })

  it('rejects ids that are not slugs', () => {
    expect(() => parseExercise(baseExercise({ id: 'Not A Slug' }))).toThrow(/id/)
  })

  it('rejects an empty test list', () => {
    expect(() => parseExercise(baseExercise({ tests: [] }))).toThrow(/tests/)
  })

  it('rejects a case without args or run', () => {
    expect(() => parseExercise(baseExercise({ tests: [{ name: 'empty' }] }))).toThrow(/args/)
  })

  it('defaults the category', () => {
    expect(parseExercise(baseExercise()).category).toBe(DEFAULT_CATEGORY)
  })

  it('keeps an explicit category', () => {
    expect(parseExercise(baseExercise({ category: 'math' })).category).toBe('math')
  })

  it('rejects an unknown category', () => {
    expect(() => parseExercise(baseExercise({ category: 'cooking' }))).toThrow(/category/)
  })

  it('uses the provided fallback category', () => {
    expect(parseExercise(baseExercise(), { defaultCategory: 'functions' }).category).toBe(
      'functions',
    )
  })

  it('exposes the eight categories', () => {
    expect(EXERCISE_CATEGORIES).toHaveLength(8)
  })

  it('requires at least one example', () => {
    expect(() => parseExercise(baseExercise({ examples: [] }))).toThrow(/examples/)
    expect(() => parseExercise(baseExercise({ examples: undefined }))).toThrow(/examples/)
  })

  it('rejects more than ten examples', () => {
    const examples = Array.from({ length: 11 }, (_, index) => ({
      input: `sample(${index})`,
      output: `${index}`,
    }))
    expect(() => parseExercise(baseExercise({ examples }))).toThrow(/examples/)
  })

  it('requires input and output in every example', () => {
    expect(() => parseExercise(baseExercise({ examples: [{ input: 'x()' }] }))).toThrow(/output/)
    expect(() => parseExercise(baseExercise({ examples: [{ output: '1' }] }))).toThrow(/input/)
    expect(() => parseExercise(baseExercise({ examples: [{ input: ' ', output: '1' }] }))).toThrow(
      /input/,
    )
    expect(() => parseExercise(baseExercise({ examples: [{ input: 'x()', output: ' ' }] }))).toThrow(
      /output/,
    )
  })

  it('rejects an example that is not an object', () => {
    expect(() => parseExercise(baseExercise({ examples: ['x()'] }))).toThrow(/examples/)
  })

  it('parses examples in order', () => {
    const examples = [
      { input: 'sample(1)', output: '2' },
      { input: 'sample(2)', output: '4' },
    ]
    expect(parseExercise(baseExercise({ examples })).examples).toEqual(examples)
  })

  it('parses the documented example with its category', () => {
    const exercise = parseExercise(exampleExercise)
    expect(exercise.id).toBe('triple')
    expect(exercise.language).toBe('typescript')
    expect(exercise.category).toBe('math')
    expect(exercise.tests.length).toBeGreaterThan(0)
  })
})
