import type { CaseResult, RunResult } from '@ts-dojo/shared'

/**
 * Removes everything that would let a challenge submission read the tests
 * before solving them.
 *
 * A run that passes every case is the reveal point, so it is returned
 * untouched and flagged. Non-`ok` results describe the submission itself
 * (compile errors, timeouts, sandbox failures) and are returned unchanged.
 */
export function applyChallenge(result: RunResult): RunResult {
  if (result.kind !== 'ok') return result

  const allPassed =
    result.cases.length > 0 && result.cases.every((test) => test.status === 'pass')
  if (allPassed) return { ...result, revealed: true }

  return { ...result, cases: result.cases.map(hideCase) }
}

/**
 * Rebuilds a case with only the fields that cannot leak the test definition.
 * An `error` message comes from the submitted code, so it stays; a value
 * mismatch message can quote the expected value, so it does not.
 */
function hideCase(test: CaseResult): CaseResult {
  const hidden: CaseResult = {
    status: test.status,
    durationMs: test.durationMs,
  }

  if (test.status === 'error' && test.message) hidden.message = test.message

  return hidden
}
