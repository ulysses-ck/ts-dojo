import { afterEach, describe, expect, it, vi } from 'vitest'
import type {
  CaseResult,
  RunResult,
  SubmissionMetrics,
} from '@ts-dojo/shared'
import { typescriptMetricsProvider } from '../metrics/typescript'
import {
  analyzeSubmission,
  buildSubmissionRecord,
  submissionStatus,
  type BuildSubmissionInput,
} from './submissions'

function ok(cases: CaseResult[], durationMs = 12): RunResult {
  return { kind: 'ok', cases, logs: [], durationMs }
}

function passingCase(overrides: Partial<CaseResult> = {}): CaseResult {
  return { name: 'passes', status: 'pass', durationMs: 1, ...overrides }
}

function failingCase(overrides: Partial<CaseResult> = {}): CaseResult {
  return { name: 'fails', status: 'fail', durationMs: 1, ...overrides }
}

const metrics: SubmissionMetrics = {
  provider: 'typescript',
  version: 1,
  cognitiveComplexity: 2,
  cognitiveLevel: 'low',
  estimatedTime: 'O(n)',
  estimatedSpace: 'O(1)',
}

function input(
  result: RunResult,
  overrides: Partial<BuildSubmissionInput> = {},
): BuildSubmissionInput {
  return {
    targetKind: 'exercise',
    targetId: 'fizzbuzz',
    language: 'typescript',
    code: 'export function f() {}',
    challenge: false,
    testCount: 2,
    result,
    metrics,
    ...overrides,
  }
}

describe('submissionStatus', () => {
  it('marks an all-green run as passed', () => {
    expect(submissionStatus(ok([passingCase()]))).toBe('passed')
  })

  it('marks a run with a failing case as failed', () => {
    expect(submissionStatus(ok([passingCase(), failingCase()]))).toBe('failed')
  })

  it('marks an ok run with zero cases as failed', () => {
    expect(submissionStatus(ok([]))).toBe('failed')
  })

  it('marks a compile error as error', () => {
    expect(
      submissionStatus({
        kind: 'compile-error',
        cases: [],
      }),
    ).toBe('error')
  })

  it('marks a timeout as error', () => {
    expect(
      submissionStatus({
        kind: 'timeout',
        cases: [],
      }),
    ).toBe('error')
  })

  it('marks a worker error as error', () => {
    expect(
      submissionStatus({
        kind: 'worker-error',
        cases: [],
      }),
    ).toBe('error')
  })

  it('marks an error case in an ok run as failed', () => {
    expect(
      submissionStatus(
        ok([{ name: 'throws', status: 'error', durationMs: 1, message: 'boom' }]),
      ),
    ).toBe('failed')
  })
})

describe('buildSubmissionRecord', () => {
  it('records a passing submission', () => {
    const record = buildSubmissionRecord(
      input(ok([passingCase(), passingCase({ name: 'other' })]), {
        testCount: 2,
      }),
    )

    expect(record).toMatchObject({
      targetKind: 'exercise',
      targetId: 'fizzbuzz',
      language: 'typescript',
      code: 'export function f() {}',
      status: 'passed',
      kind: 'ok',
      testCount: 2,
      passedCount: 2,
      durationMs: 12,
      challenge: false,
      metrics,
    })
    expect(record.cases).toHaveLength(2)
  })

  it('rounds fractional durations to integer milliseconds', () => {
    const record = buildSubmissionRecord(
      input(ok([passingCase()], 2.6), { testCount: 1 }),
    )

    expect(record.durationMs).toBe(3)
  })

  it('records a failing submission', () => {
    const record = buildSubmissionRecord(
      input(ok([passingCase(), failingCase()]), { testCount: 2 }),
    )

    expect(record.status).toBe('failed')
    expect(record.passedCount).toBe(1)
  })

  it('records an ok run with zero cases as failed', () => {
    expect(buildSubmissionRecord(input(ok([]))).status).toBe('failed')
  })

  it('records a compile error with null metrics', () => {
    const record = buildSubmissionRecord(
      input({
        kind: 'compile-error',
        cases: [],
        logs: [],
        durationMs: 5,
        error: 'Unexpected token',
      }),
    )

    expect(record).toMatchObject({
      status: 'error',
      kind: 'compile-error',
      cases: [],
      passedCount: 0,
      durationMs: 5,
      error: 'Unexpected token',
      metrics: null,
    })
  })

  it.each(['timeout', 'worker-error'] as const)(
    'records a %s with null metrics',
    (kind) => {
      const record = buildSubmissionRecord(
        input({ kind, cases: [], logs: [], durationMs: 9, error: 'failed' }),
      )

      expect(record.status).toBe('error')
      expect(record.kind).toBe(kind)
      expect(record.metrics).toBeNull()
    },
  )

  it('redacts a failed challenge submission', () => {
    const record = buildSubmissionRecord(
      input(
        ok([
          passingCase({ expected: '1', received: '1' }),
          failingCase({ expected: '2', received: '3' }),
        ]),
        { challenge: true },
      ),
    )

    expect(record.status).toBe('failed')
    expect(record.challenge).toBe(true)
    for (const test of record.cases) {
      expect(test.name).toBeUndefined()
      expect(test.expected).toBeUndefined()
      expect(test.received).toBeUndefined()
    }
  })

  it('keeps the full cases of a passing challenge submission', () => {
    const record = buildSubmissionRecord(
      input(
        ok([passingCase({ expected: '1', received: '1' })]),
        { challenge: true },
      ),
    )

    expect(record.status).toBe('passed')
    expect(record.challenge).toBe(true)
    expect(record.cases[0]?.name).toBe('passes')
    expect(record.cases[0]?.expected).toBe('1')
    expect('revealed' in record).toBe(false)
  })

  it('does not mutate the input result when redacting', () => {
    const result = ok([failingCase({ expected: '2', received: '3' })])
    buildSubmissionRecord(input(result, { challenge: true }))

    expect(result.cases[0]?.name).toBe('fails')
    expect(result.cases[0]?.expected).toBe('2')
    expect(result.cases[0]?.received).toBe('3')
  })
})

describe('analyzeSubmission', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('returns TypeScript metrics', () => {
    const result = analyzeSubmission(
      'typescript',
      'function f(xs: number[]) { for (const x of xs) {} }',
    )

    expect(result).toMatchObject({
      provider: 'typescript',
      version: 1,
      estimatedTime: 'O(n)',
    })
  })

  it('returns null for unsupported languages', () => {
    expect(analyzeSubmission('python', 'def f(): pass')).toBeNull()
  })

  it('returns null when the provider throws', () => {
    vi.spyOn(typescriptMetricsProvider, 'analyze').mockImplementation(() => {
      throw new Error('analysis failed')
    })
    vi.spyOn(console, 'error').mockImplementation(() => {})

    expect(analyzeSubmission('typescript', 'function f() {}')).toBeNull()
  })
})
