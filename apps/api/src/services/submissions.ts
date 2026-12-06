import type { RunResult, SubmissionStatus } from '@ts-dojo/shared'

/**
 * A run that did not complete is an error. An `ok` run passes only when it has
 * at least one case and every case passed.
 */
export function submissionStatus(
  result: Pick<RunResult, 'kind' | 'cases'>,
): SubmissionStatus {
  if (result.kind !== 'ok') return 'error'

  const allPassed =
    result.cases.length > 0 && result.cases.every((test) => test.status === 'pass')

  return allPassed ? 'passed' : 'failed'
}
