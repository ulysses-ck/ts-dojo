import { describe, expect, it } from 'vitest'
import type { Exercise, ExerciseSummary } from '@ts-dojo/shared'
import { badRequest } from '../errors'
import { importExercises, type BulkImportDependencies } from './bulk-exercises'

function validRaw(id = 'sample', overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id,
    title: `Exercise ${id}`,
    category: 'math',
    statement: 'Do the thing.',
    entry: 'sample',
    starter: 'export function sample(): void {}',
    examples: [{ input: 'sample()', output: 'undefined' }],
    tests: [{ name: 'runs', args: [], expected: undefined }],
    ...overrides,
  }
}

function summaryFor(exercise: Exercise): ExerciseSummary {
  return {
    id: exercise.id,
    title: exercise.title,
    level: exercise.level,
    category: exercise.category,
    language: exercise.language,
    tags: exercise.tags,
    summary: exercise.summary,
    origin: 'custom',
    testCount: exercise.tests.length,
  }
}

function deps(overrides: Partial<BulkImportDependencies> = {}): BulkImportDependencies {
  return {
    hasExercise: async () => false,
    validate: async () => {},
    create: async (exercise) => summaryFor(exercise),
    ...overrides,
  }
}

describe('importExercises', () => {
  it('creates valid items and reports summaries', async () => {
    const result = await importExercises([validRaw('one'), validRaw('two')], deps())

    expect(result.total).toBe(2)
    expect(result.created.map((item) => item.id)).toEqual(['one', 'two'])
    expect(result.skipped).toEqual([])
    expect(result.failed).toEqual([])
  })

  it('skips duplicates without validating them', async () => {
    const result = await importExercises(
      [validRaw('existing')],
      deps({
        hasExercise: async () => true,
        validate: async () => {
          throw new Error('duplicates must not be validated')
        },
      }),
    )

    expect(result.created).toEqual([])
    expect(result.skipped).toEqual([{ index: 0, id: 'existing', reason: 'exists' }])
  })

  it('continues after a parse failure', async () => {
    const result = await importExercises(
      [validRaw('Not A Slug'), validRaw('good')],
      deps(),
    )

    expect(result.failed).toHaveLength(1)
    expect(result.failed[0].index).toBe(0)
    expect(result.failed[0].error).toMatch(/invalid/)
    expect(result.created.map((item) => item.id)).toEqual(['good'])
  })

  it('continues after a validation failure and preserves the details', async () => {
    const result = await importExercises(
      [validRaw('bad'), validRaw('good')],
      deps({
        validate: async (exercise) => {
          if (exercise.id === 'bad') {
            throw badRequest('The reference solution failed.', ['case 1'])
          }
        },
      }),
    )

    expect(result.failed).toHaveLength(1)
    expect(result.failed[0]).toMatchObject({
      index: 0,
      id: 'bad',
      error: 'The reference solution failed.',
      details: ['case 1'],
    })
    expect(result.created.map((item) => item.id)).toEqual(['good'])
  })

  it('accepts a bare array and an object wrapper', async () => {
    const bare = await importExercises([validRaw('bare')], deps())
    const wrapped = await importExercises({ exercises: [validRaw('wrapped')] }, deps())

    expect(bare.created.map((item) => item.id)).toEqual(['bare'])
    expect(wrapped.created.map((item) => item.id)).toEqual(['wrapped'])
  })

  it('rejects an empty payload', async () => {
    await expect(importExercises([], deps())).rejects.toMatchObject({ status: 400 })
  })

  it('rejects more than 100 items', async () => {
    const many = Array.from({ length: 101 }, (_, index) => validRaw(`item-${index}`))

    await expect(importExercises(many, deps())).rejects.toMatchObject({ status: 400 })
  })

  it('rejects a payload that is not an array or a wrapper', async () => {
    await expect(importExercises({ nope: true }, deps())).rejects.toMatchObject({ status: 400 })
  })

  it('fails an item with an unsupported language', async () => {
    const result = await importExercises([validRaw('python', { language: 'python' })], deps())

    expect(result.failed).toHaveLength(1)
    expect(result.failed[0].error).toMatch(/language/)
    expect(result.created).toEqual([])
  })
})
