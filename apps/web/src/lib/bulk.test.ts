import { describe, expect, it } from 'vitest'
import { chunkItems, mergeBulkResults, parseBulkPayload } from './bulk'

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
