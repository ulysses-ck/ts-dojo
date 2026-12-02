import type { CaseResult, RunResult, TestCase } from '@ts-dojo/shared'
import { buildProgram, RESULT_MARKER } from '../harness/program'
import { getLanguageRunner } from './languages'
import { executeInPiston, type PistonExecution } from './piston'

export interface RunnableExercise {
  language: string
  entry: string
  tests: TestCase[]
}

const RUN_KINDS = new Set<string>([
  'ok',
  'compile-error',
  'timeout',
  'worker-error',
])

/**
 * Runs submitted code against an exercise. The caller is responsible for not
 * accepting tests from the client: they come from the stored exercise.
 */
export async function runExercise(
  exercise: RunnableExercise,
  code: string,
): Promise<RunResult> {
  const startedAt = Date.now()
  const language = getLanguageRunner(exercise.language)
  const transpiled = language.transpile(code)

  if (!transpiled.ok) {
    return {
      kind: 'compile-error',
      cases: [],
      logs: [],
      durationMs: Date.now() - startedAt,
      error: transpiled.error,
    }
  }

  const program = buildProgram({
    code: transpiled.code,
    entry: exercise.entry,
    tests: exercise.tests,
  })

  const execution = await executeInPiston({
    language: language.pistonLanguage,
    version: language.pistonVersion,
    files: [{ name: language.fileName, content: program }],
  })

  return parseExecution(execution, Date.now() - startedAt)
}

function parseExecution(execution: PistonExecution, fallbackDurationMs: number): RunResult {
  if (execution.signal) {
    const timedOut = execution.signal === 'SIGKILL'
    return {
      kind: timedOut ? 'timeout' : 'worker-error',
      cases: [],
      logs: [],
      durationMs: execution.wallTimeMs || fallbackDurationMs,
      error: timedOut
        ? 'Execution exceeded the time limit. Is there an infinite loop?'
        : `Execution failed with signal ${execution.signal}.${execution.stderr ? `\n${execution.stderr}` : ''}`,
    }
  }

  const markerIndex = execution.stdout.lastIndexOf(RESULT_MARKER)
  if (markerIndex === -1) {
    const detail = (execution.stderr || execution.stdout).trim().slice(0, 800)
    return {
      kind: 'worker-error',
      cases: [],
      logs: [],
      durationMs: execution.wallTimeMs || fallbackDurationMs,
      error: detail
        ? `The sandbox did not return a result:\n${detail}`
        : 'The sandbox did not return a result.',
    }
  }

  const payload = execution.stdout
    .slice(markerIndex + RESULT_MARKER.length)
    .split('\n', 1)[0]

  const parsed = safeParse(payload)
  if (!parsed || typeof parsed.kind !== 'string' || !RUN_KINDS.has(parsed.kind) || !Array.isArray(parsed.cases)) {
    return {
      kind: 'worker-error',
      cases: [],
      logs: [],
      durationMs: execution.wallTimeMs || fallbackDurationMs,
      error:
        'The sandbox result could not be read. It may have exceeded the output limit configured for the execution service.',
    }
  }

  return {
    kind: parsed.kind as RunResult['kind'],
    cases: parsed.cases.filter(isCaseResult),
    logs: Array.isArray(parsed.logs) ? parsed.logs.filter(isString).slice(-200) : [],
    durationMs: typeof parsed.durationMs === 'number' ? parsed.durationMs : fallbackDurationMs,
    ...(typeof parsed.error === 'string' ? { error: parsed.error } : {}),
  }
}

function safeParse(input: string): Partial<RunResult> | null {
  try {
    const value: unknown = JSON.parse(input)
    return typeof value === 'object' && value !== null ? (value as Partial<RunResult>) : null
  } catch {
    return null
  }
}

function isCaseResult(value: unknown): value is CaseResult {
  if (typeof value !== 'object' || value === null) return false
  const candidate = value as Partial<CaseResult>
  return (
    typeof candidate.name === 'string' &&
    (candidate.status === 'pass' || candidate.status === 'fail' || candidate.status === 'error')
  )
}

function isString(value: unknown): value is string {
  return typeof value === 'string'
}
