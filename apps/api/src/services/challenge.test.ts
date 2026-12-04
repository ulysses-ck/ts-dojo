import { describe, expect, it } from 'vitest'
import type { CaseResult, RunResult } from '@ts-dojo/shared'
import { applyChallenge } from './challenge'

function okResult(cases: CaseResult[]): RunResult {
  return { kind: 'ok', cases, logs: ['kept'], durationMs: 12 }
}

describe('applyChallenge', () => {
  it('hides names, expected and received on a failing run', () => {
    const result = okResult([
      {
        name: 'adds two numbers',
        status: 'fail',
        durationMs: 3,
        expected: '4',
        received: '5',
        message: 'The returned value does not match the expected one.',
      },
      { name: 'adds zero', status: 'pass', durationMs: 1 },
    ])

    expect(applyChallenge(result)).toEqual({
      kind: 'ok',
      logs: ['kept'],
      durationMs: 12,
      cases: [
        { status: 'fail', durationMs: 3 },
        { status: 'pass', durationMs: 1 },
      ],
    })
  })

  it('keeps the message of a case that errored', () => {
    const result = okResult([
      {
        name: 'handles an empty array',
        status: 'error',
        durationMs: 2,
        message: 'TypeError: Cannot read properties of undefined',
      },
    ])

    expect(applyChallenge(result).cases[0]).toEqual({
      status: 'error',
      durationMs: 2,
      message: 'TypeError: Cannot read properties of undefined',
    })
  })

  it('reveals the full run when every case passes', () => {
    const result = okResult([
      {
        name: 'adds two numbers',
        status: 'pass',
        durationMs: 3,
        expected: '4',
        received: '4',
      },
    ])

    const challenged = applyChallenge(result)

    expect(challenged.revealed).toBe(true)
    expect(challenged.cases).toEqual(result.cases)
  })

  it('does not treat an empty ok result as a pass', () => {
    const result = okResult([])

    expect(applyChallenge(result)).toEqual({ ...result, cases: [] })
    expect(applyChallenge(result).revealed).toBeUndefined()
  })

  it('returns non-ok results unchanged', () => {
    const result: RunResult = {
      kind: 'compile-error',
      cases: [],
      logs: [],
      durationMs: 5,
      error: 'Unexpected token',
    }

    expect(applyChallenge(result)).toBe(result)
  })
})
