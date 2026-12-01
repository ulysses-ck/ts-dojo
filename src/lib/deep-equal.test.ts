import { describe, expect, it } from 'vitest'
import { deepEqual } from './deep-equal'

describe('deepEqual', () => {
  it('compara primitivos', () => {
    expect(deepEqual(1, 1)).toBe(true)
    expect(deepEqual('a', 'a')).toBe(true)
    expect(deepEqual(null, null)).toBe(true)
    expect(deepEqual(null, undefined)).toBe(false)
    expect(deepEqual(1, '1')).toBe(false)
  })

  it('trata NaN como igual a NaN', () => {
    expect(deepEqual(Number.NaN, Number.NaN)).toBe(true)
  })

  it('compara arreglos y objetos anidados', () => {
    expect(deepEqual([1, [2]], [1, [2]])).toBe(true)
    expect(deepEqual({ a: { b: 1 } }, { a: { b: 1 } })).toBe(true)
    expect(deepEqual({ a: 1 }, { a: 1, b: 2 })).toBe(false)
    expect(deepEqual({ a: 1, b: 2 }, { b: 2, a: 1 })).toBe(true)
  })

  it('distingue arreglos de objetos', () => {
    expect(deepEqual([], {})).toBe(false)
    expect(deepEqual({ 0: 'a' }, ['a'])).toBe(false)
  })

  it('compara fechas, Map y Set', () => {
    expect(deepEqual(new Date(0), new Date(0))).toBe(true)
    expect(deepEqual(new Map([['a', 1]]), new Map([['a', 1]]))).toBe(true)
    expect(deepEqual(new Set([1, 2]), new Set([2, 1]))).toBe(true)
  })

  it('does not hang on circular structures', () => {
    const a: Record<string, unknown> = {}
    a.self = a
    const b: Record<string, unknown> = {}
    b.self = b
    expect(deepEqual(a, b)).toBe(true)

    const c: Record<string, unknown> = { self: {} }
    expect(deepEqual(a, c)).toBe(false)
  })
})
