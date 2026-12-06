import { describe, expect, it } from 'vitest'
import { getMetricsProvider } from './registry'
import { levelFor, typescriptMetricsProvider } from './typescript'

function analyze(code: string) {
  const metrics = typescriptMetricsProvider.analyze(code)
  if (!metrics) throw new Error('Expected metrics')
  return metrics
}

describe('typescript cognitive complexity', () => {
  it('scores a simple branch', () => {
    expect(
      analyze('function f(x: number) { if (x > 0) return 1; return 0 }')
        .cognitiveComplexity,
    ).toBe(1)
  })

  it('adds nesting for nested structures', () => {
    const code = `
      function f(xs: number[]) {
        for (const x of xs) {
          if (x > 0) {
            while (x > 1) { break }
          }
        }
      }
    `
    expect(analyze(code).cognitiveComplexity).toBe(6)
  })

  it('scores else if as one more branch without nesting', () => {
    const code = `
      function f(x: number) {
        if (x > 0) return 1
        else if (x < 0) return -1
        return 0
      }
    `
    expect(analyze(code).cognitiveComplexity).toBe(2)
  })

  it('counts one logical sequence', () => {
    expect(
      analyze(
        'function f(a: boolean, b: boolean, c: boolean) { return a && b && c }',
      ).cognitiveComplexity,
    ).toBe(1)
  })

  it('adds one for direct recursion', () => {
    expect(
      analyze('function f(n: number) { return n <= 1 ? 1 : n * f(n - 1) }')
        .cognitiveComplexity,
    ).toBe(2)
  })

  it('reports the maximum scope, not the sum', () => {
    const code = `
      function a(x: number) { if (x) return 1; return 0 }
      function b(x: number, y: number) {
        if (x) { if (y) { return 1 } }
        return 0
      }
    `
    expect(analyze(code).cognitiveComplexity).toBe(3)
  })

  it('scores top-level code as a scope', () => {
    expect(analyze('if (true) { console.log("x") }').cognitiveComplexity).toBe(
      1,
    )
  })

  it('reports the provider id and version', () => {
    const metrics = analyze('function f() {}')
    expect(metrics.provider).toBe('typescript')
    expect(metrics.version).toBe(1)
    expect(metrics.estimatedTime).toBe('unknown')
    expect(metrics.estimatedSpace).toBe('unknown')
  })
})

describe('levelFor', () => {
  it('maps the low range', () => {
    expect(levelFor(0)).toBe('low')
    expect(levelFor(5)).toBe('low')
  })

  it('maps the medium range', () => {
    expect(levelFor(6)).toBe('medium')
    expect(levelFor(15)).toBe('medium')
  })

  it('maps the high range', () => {
    expect(levelFor(16)).toBe('high')
  })
})

describe('getMetricsProvider', () => {
  it('returns the TypeScript provider for typescript', () => {
    expect(getMetricsProvider('typescript')).toBe(typescriptMetricsProvider)
  })

  it('returns undefined for unsupported languages', () => {
    expect(getMetricsProvider('python')).toBeUndefined()
  })
})
