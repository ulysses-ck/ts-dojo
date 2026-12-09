import type { ExerciseCategory } from './categories'

export type Level = 'beginner' | 'intermediate' | 'advanced'

/** Where an exercise came from. Seed rows are imported once and never edited. */
export type ExerciseOrigin = 'seed' | 'custom'

export interface TestCase {
  /** Short, descriptive name shown in the results panel. */
  name: string
  /** Arguments used to call the exported function. */
  args?: unknown[]
  /**
   * Alternative to `args` for cases that need their own logic (counting calls,
   * checking async ordering, etc.). It is the body of an async function that
   * receives `solve` and returns the actual value.
   */
  run?: string
  /** Expected value, compared structurally. */
  expected?: unknown
  /**
   * When the case is expected to throw. `true` accepts any error; a string
   * requires the error message to include it.
   */
  throws?: true | string
}

/** A worked example shown to the learner before they start coding. */
export interface ExerciseExample {
  /** Call or setup expression shown to the learner. */
  input: string
  /** Expected result for that input. */
  output: string
}

/**
 * Full exercise, tests and reference solution included. This is the shape
 * stored in PostgreSQL and consumed by the runner; it is never sent to the
 * browser whole, because tests must stay on the server.
 */
export interface Exercise {
  id: string
  title: string
  level: Level
  /** Primary topic of the exercise. */
  category: ExerciseCategory
  /** Runtime that executes the exercise. Only `typescript` is supported today. */
  language: string
  tags: string[]
  summary: string
  /** Markdown statement. */
  statement: string
  /** Name of the function the runner looks up in the user's module. */
  entry: string
  starter: string
  solution?: string
  hints: string[]
  /** Worked input/output pairs rendered in the workspace. */
  examples: ExerciseExample[]
  tests: TestCase[]
  /** Suggested position in the catalog. */
  order?: number
}

/** An exercise as stored by the API, including where it came from. */
export interface ExerciseRecord extends Exercise {
  origin: ExerciseOrigin
}

/** Catalog entry returned by `GET /api/exercises`. Tests are not included. */
export interface ExerciseSummary {
  id: string
  title: string
  level: Level
  category: ExerciseCategory
  language: string
  tags: string[]
  summary: string
  order?: number
  origin: ExerciseOrigin
  testCount: number
}

/** Workspace payload returned by `GET /api/exercises/:id`. No tests. */
export interface ExerciseDetail extends ExerciseSummary {
  statement: string
  entry: string
  starter: string
  solution?: string
  hints: string[]
  /** Worked input/output pairs rendered in the workspace. */
  examples: ExerciseExample[]
}

export interface BulkExerciseSkip {
  index: number
  id: string
  reason: 'exists'
}

export interface BulkExerciseFailure {
  index: number
  id?: string
  error: string
  details: string[]
}

export interface BulkExerciseResult {
  total: number
  created: ExerciseSummary[]
  skipped: BulkExerciseSkip[]
  failed: BulkExerciseFailure[]
}

export interface CaseResult {
  /**
   * Case name. Absent in a challenge run until every case passes, so the
   * client renders a generic label instead.
   */
  name?: string
  status: 'pass' | 'fail' | 'error'
  durationMs: number
  expected?: string
  received?: string
  message?: string
}

export interface RunResult {
  kind: 'ok' | 'compile-error' | 'timeout' | 'worker-error'
  cases: CaseResult[]
  logs: string[]
  durationMs: number
  error?: string
  /** A challenge run passed every case, so the details were revealed. */
  revealed?: boolean
}

export interface RunRequest {
  code: string
  /** Hide test details until every case passes. */
  challenge?: boolean
}

export interface ApiError {
  error: string
  details?: string[]
}

export interface HealthResponse {
  status: 'ok' | 'degraded'
  database: 'ok' | 'unavailable'
  piston: 'ok' | 'unavailable'
}
