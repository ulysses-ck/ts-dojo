import type { CaseResult, RunResult } from './types'

/** A submission belongs to an exercise or, later, to a robot puzzle. */
export type SubmissionTargetKind = 'exercise' | 'puzzle'

export type SubmissionStatus = 'passed' | 'failed' | 'error'

export type MetricLevel = 'low' | 'medium' | 'high'

/**
 * Static complexity classes. The UI labels these as estimates: they come from
 * an AST heuristic, not from measuring runtime on generated inputs.
 */
export type ComplexityClass =
  | 'O(1)'
  | 'O(log n)'
  | 'O(n)'
  | 'O(n log n)'
  | 'O(n^2)'
  | 'O(n^3)'
  | 'O(2^n)'
  | 'O(n!)'
  | 'unknown'

export interface SubmissionMetrics {
  /** Provider id, for example "typescript". */
  provider: string
  /** Provider algorithm version. Bump when the heuristic changes. */
  version: number
  /** Maximum function score, with top-level code counted as a scope. */
  cognitiveComplexity: number
  cognitiveLevel: MetricLevel
  estimatedTime: ComplexityClass
  estimatedSpace: ComplexityClass
}

export interface SubmissionSummary {
  id: string
  targetKind: SubmissionTargetKind
  targetId: string
  language: string
  status: SubmissionStatus
  kind: RunResult['kind']
  durationMs: number
  testCount: number
  passedCount: number
  challenge: boolean
  metrics: SubmissionMetrics | null
  createdAt: string
}

export interface Submission extends SubmissionSummary {
  code: string
  cases: CaseResult[]
  error?: string
}

export interface SubmissionPage {
  items: SubmissionSummary[]
  total: number
  limit: number
  offset: number
}

export interface CreateSubmissionRequest {
  code: string
  challenge?: boolean
}
