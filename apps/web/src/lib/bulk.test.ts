import { describe, expect, it, vi } from 'vitest'
import type { BulkExerciseResult, ExerciseSummary } from '@ts-dojo/shared'
import { chunkItems, mergeBulkResults, parseBulkPayload, runBulkImport } from './bulk'

describe('parseBulkPayload', () => {
  it('parses a bare array', () => {
    expect(parseBulkPayload('[{"id":"a"}]')).toEqual({ ok: true, exercises: [{ id: 'a' }] })
  })

  it('parses an object wrapper', () => {
    expect(parseBulkPayload('{"exercises":[{"id":"a"}]}')).toEqual({
      ok: true,
      exercises: [{ id: 'a' }],
    })
  })

  it('reports invalid JSON', () => {
    expect(parseBulkPayload('{')).toEqual({ ok: false, error: 'invalid-json' })
  })

  it('reports an invalid shape', () => {
    expect(parseBulkPayload('{"items":[]}')).toEqual({ ok: false, error: 'invalid-shape' })
  })

  it('reports an empty batch', () => {
    expect(parseBulkPayload('[]')).toEqual({ ok: false, error: 'empty' })
  })
})

describe('chunkItems', () => {
  it('chunks items', () => {
    expect(chunkItems([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]])
  })
})

function summary(id: string): ExerciseSummary {
  return {
    id,
    title: id,
    level: 'beginner',
    category: 'math',
    language: 'typescript',
    tags: [],
    summary: '',
    origin: 'custom',
    testCount: 1,
  }
}

function result(total: number, created: string[] = []): BulkExerciseResult {
  return { total, created: created.map(summary), skipped: [], failed: [] }
}

describe('runBulkImport', () => {
  it('imports in chunks, reports progress and invalidates once', async () => {
    const create = vi.fn(async ({ exercises }: { exercises: unknown[] }) =>
      result(exercises.length, exercises.map((_, index) => `item-${index}`)),
    )
    const invalidate = vi.fn(async () => {})
    const progress: Array<[number, number]> = []

    const outcome = await runBulkImport(
      ['a', 'b', 'c'],
      {
        create,
        invalidate,
        onProgress: (done, total) => progress.push([done, total]),
      },
      1,
    )

    expect(create).toHaveBeenCalledTimes(3)
    expect(progress).toEqual([
      [1, 3],
      [2, 3],
      [3, 3],
    ])
    expect(outcome.error).toBeNull()
    expect(outcome.result.total).toBe(3)
    expect(invalidate).toHaveBeenCalledTimes(1)
  })

  it('keeps the partial result and invalidates when a later chunk fails', async () => {
    const create = vi
      .fn()
      .mockResolvedValueOnce(result(1, ['one']))
      .mockRejectedValueOnce(new Error('boom'))
    const invalidate = vi.fn(async () => {})

    const outcome = await runBulkImport(['a', 'b'], { create, invalidate }, 1)

    expect(outcome.error).toBeInstanceOf(Error)
    expect(outcome.result.created.map((item) => item.id)).toEqual(['one'])
    expect(invalidate).toHaveBeenCalledTimes(1)
  })

  it('does not invalidate when the first chunk fails', async () => {
    const create = vi.fn().mockRejectedValueOnce(new Error('boom'))
    const invalidate = vi.fn(async () => {})

    const outcome = await runBulkImport(['a', 'b'], { create, invalidate }, 1)

    expect(outcome.error).toBeInstanceOf(Error)
    expect(outcome.result.total).toBe(0)
    expect(invalidate).not.toHaveBeenCalled()
  })
})

describe('mergeBulkResults', () => {
  it('merges results and reindexes failures', () => {
    const merged = mergeBulkResults([
      {
        total: 1,
        created: [],
        skipped: [],
        failed: [{ index: 0, id: 'a', error: 'x', details: [] }],
      },
      {
        total: 1,
        created: [],
        skipped: [],
        failed: [{ index: 0, id: 'b', error: 'y', details: [] }],
      },
    ])

    expect(merged.total).toBe(2)
    expect(merged.failed.map((item) => item.index)).toEqual([0, 1])
  })
})
