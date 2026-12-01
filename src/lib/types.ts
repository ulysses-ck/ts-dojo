export type Level = 'beginner' | 'intermediate' | 'advanced'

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

export interface Exercise {
  id: string
  title: string
  level: Level
  tags: string[]
  summary: string
  /** Markdown statement. */
  statement: string
  /** Name of the function the runner looks up in the user's module. */
  entry: string
  starter: string
  solution?: string
  hints: string[]
  tests: TestCase[]
  /** Suggested position in the catalog. */
  order?: number
}

export interface CaseResult {
  name: string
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
}

export interface RunRequest {
  code: string
  entry: string
  tests: TestCase[]
}
