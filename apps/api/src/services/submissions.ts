import type {
  RunResult,
  SubmissionMetrics,
  SubmissionStatus,
  SubmissionTargetKind,
} from '@ts-dojo/shared'
import type { NewSubmission } from '../db/submissions'
import { getMetricsProvider } from '../metrics/registry'
import { applyChallenge } from './challenge'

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

export interface BuildSubmissionInput {
  targetKind: SubmissionTargetKind
  targetId: string
  language: string
  code: string
  challenge: boolean
  testCount: number
  result: RunResult
  metrics: SubmissionMetrics | null
}

/**
 * Builds the immutable row for one submission. Challenge redaction happens
 * before the record is built, so a failed attempt can never store test names,
 * expected values or received values. The input is not mutated.
 */
export function buildSubmissionRecord(
  input: BuildSubmissionInput,
): NewSubmission {
  const result = input.challenge ? applyChallenge(input.result) : input.result
  const passedCount = result.cases.filter((test) => test.status === 'pass').length

  return {
    targetKind: input.targetKind,
    targetId: input.targetId,
    language: input.language,
    code: input.code,
    status: submissionStatus(result),
    kind: result.kind,
    cases: result.cases,
    testCount: input.testCount,
    passedCount,
    // The runner reports fractional milliseconds; the column stores integers.
    durationMs: Math.round(result.durationMs),
    ...(result.error ? { error: result.error } : {}),
    // Metrics only describe code that compiled and ran; errors carry null.
    metrics: result.kind === 'ok' ? input.metrics : null,
    challenge: input.challenge,
  }
}

/**
 * Runs the language's metrics provider. Analysis is best effort: an
 * unsupported language or a provider failure yields null and never blocks the
 * submission from being stored.
 */
export function analyzeSubmission(
  language: string,
  code: string,
): SubmissionMetrics | null {
  const provider = getMetricsProvider(language)
  if (!provider) return null

  try {
    return provider.analyze(code)
  } catch (error) {
    console.error('Metrics analysis failed', error)
    return null
  }
}
