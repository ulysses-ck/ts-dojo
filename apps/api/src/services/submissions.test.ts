import { describe, expect, it } from 'vitest'
import type { CaseResult, RunResult } from '@ts-dojo/shared'
import { submissionStatus } from './submissions'

function ok(cases: CaseResult[]): RunResult {
  return { kind: 'ok', cases, logs: [], durationMs: 1 }
}

function passingCase(): CaseResult {
  return { name: 'passes', status: 'pass', durationMs: 1 }
}

function failingCase(): CaseResult {
  return { name: 'fails', status: 'fail', durationMs: 1 }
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
