import type { SubmissionMetrics } from '@ts-dojo/shared'

/**
 * A metrics provider analyzes source code without executing it. Providers are
 * selected by language, so the submission service stays language-agnostic.
 */
export interface MetricsProvider {
  readonly id: string
  readonly version: number
  analyze(code: string): SubmissionMetrics | null
}
