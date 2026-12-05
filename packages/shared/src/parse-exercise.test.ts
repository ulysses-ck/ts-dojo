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

  it('parses the documented example with its category', () => {
    const exercise = parseExercise(exampleExercise)
    expect(exercise.id).toBe('triple')
    expect(exercise.language).toBe('typescript')
    expect(exercise.category).toBe('math')
    expect(exercise.tests.length).toBeGreaterThan(0)
  })
})
