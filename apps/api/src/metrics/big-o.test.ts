import { describe, expect, it } from 'vitest'
import { typescriptMetricsProvider } from './typescript'

function analyze(code: string) {
  const metrics = typescriptMetricsProvider.analyze(code)
  if (!metrics) throw new Error('Expected metrics')
  return metrics
}

describe('estimated time complexity', () => {
  it('is O(1) for straight-line scalar code', () => {
    expect(
      analyze('function f(n: number) { const x = n + 1; return x }').estimatedTime,
    ).toBe('O(1)')
  })

  it('is O(n) for one loop', () => {
    expect(
      analyze('function f(xs: number[]) { for (const x of xs) {} }').estimatedTime,
    ).toBe('O(n)')
  })

  it('is O(n^2) for two nested loops', () => {
    const code = `
      function f(xs: number[]) {
        for (const x of xs) { for (const y of xs) {} }
      }
    `
    expect(analyze(code).estimatedTime).toBe('O(n^2)')
  })

  it('is O(n^3) for three nested loops', () => {
    const code = `
      function f(xs: number[]) {
        for (const x of xs) {
          for (const y of xs) {
            for (const z of xs) {}
          }
        }
      }
    `
    expect(analyze(code).estimatedTime).toBe('O(n^3)')
  })

  it('is unknown for four nested loops', () => {
    const code = `
      function f(xs: number[]) {
        for (const a of xs) {
          for (const b of xs) {
            for (const c of xs) {
              for (const d of xs) {}
            }
          }
        }
      }
    `
    expect(analyze(code).estimatedTime).toBe('unknown')
  })

  it('is O(n) for sequential loops', () => {
    const code = `
      function f(xs: number[]) {
        for (const x of xs) {}
        for (const y of xs) {}
      }
    `
    expect(analyze(code).estimatedTime).toBe('O(n)')
  })

  it('is O(log n) for a halving loop', () => {
    const code = `
      function f(n: number) {
        for (let i = n; i > 0; i = i / 2) {}
      }
    `
    expect(analyze(code).estimatedTime).toBe('O(log n)')
  })

  it('is O(n log n) for sort', () => {
    expect(
      analyze('function f(xs: number[]) { return xs.sort() }').estimatedTime,
    ).toBe('O(n log n)')
  })

  it.each(['map', 'filter', 'reduce', 'forEach'])(
    'is O(n) for %s',
    (method) => {
      const code = `function f(xs: number[]) { return xs.${method}((x: number) => x) }`
      expect(analyze(code).estimatedTime).toBe('O(n)')
    },
  )

  it('is O(n) for Array.from', () => {
    const code = `
      function f(n: number) {
        return Array.from({ length: n }, (_, index) => index)
      }
    `
    expect(analyze(code).estimatedTime).toBe('O(n)')
  })

  it('multiplies a loop and a traversal', () => {
    const code = `
      function f(xs: number[]) {
        for (const x of xs) {
          xs.map((y) => y)
        }
      }
    `
    expect(analyze(code).estimatedTime).toBe('O(n^2)')
  })

  it('is O(n) for single recursion', () => {
    expect(
      analyze('function f(n: number) { return n <= 1 ? 1 : n * f(n - 1) }')
        .estimatedTime,
    ).toBe('O(n)')
  })

  it('is O(2^n) for double recursion', () => {
    expect(
      analyze(
        'function f(n: number) { return n <= 1 ? 1 : f(n - 1) + f(n - 2) }',
      ).estimatedTime,
    ).toBe('O(2^n)')
  })

  it('is unknown for recursion combined with a loop', () => {
    const code = `
      function f(n: number) {
        for (let i = 0; i < n; i++) {}
        return n <= 1 ? 1 : f(n - 1)
      }
    `
    expect(analyze(code).estimatedTime).toBe('unknown')
  })

  it('is unknown for sort inside a loop', () => {
    const code = `
      function f(xs: number[]) {
        for (const x of xs) { xs.sort() }
      }
    `
    expect(analyze(code).estimatedTime).toBe('unknown')
  })

  it('is unknown for eval', () => {
    expect(analyze('function f() { eval("1") }').estimatedTime).toBe('unknown')
  })
})

describe('estimated space complexity', () => {
  it('is O(1) for scalars', () => {
    expect(
      analyze('function f(n: number) { const x = n + 1; return x }')
        .estimatedSpace,
    ).toBe('O(1)')
  })

  it('is O(n) for a collection allocation', () => {
    expect(
      analyze('function f(xs: number[]) { return xs.map((x) => x) }')
        .estimatedSpace,
    ).toBe('O(n)')
  })

  it('is O(n) for a collection constructor', () => {
    expect(analyze('function f() { return new Map() }').estimatedSpace).toBe(
      'O(n)',
    )
  })

  it('is O(n) for recursion', () => {
    expect(
      analyze('function f(n: number) { return n <= 1 ? 1 : f(n - 1) }')
        .estimatedSpace,
    ).toBe('O(n)')
  })

  it('is O(n^2) for nested collections', () => {
    expect(
      analyze('function f() { return [[1, 2], [3, 4]] }').estimatedSpace,
    ).toBe('O(n^2)')
  })

  it('is unknown for eval', () => {
    expect(analyze('function f() { eval("1") }').estimatedSpace).toBe(
      'unknown',
    )
  })
})
