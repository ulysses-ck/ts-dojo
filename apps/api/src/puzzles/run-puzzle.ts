import type {
  PuzzleAction,
  PuzzleRunResult,
  PuzzleRuntime,
} from '@ts-dojo/shared'
import { getLanguageRunner } from '../runner/languages'
import { executeInPiston, type PistonExecution } from '../runner/piston'
import { PUZZLE_RESULT_MARKER, replayPuzzle } from './engine'
import { buildPuzzleProgram } from './program'

export type RunnablePuzzle = PuzzleRuntime & { language: string }

const KNOWN_ACTIONS = new Set<string>(['move', 'turnLeft', 'turnRight', 'collect', 'wait'])
const KNOWN_STOPS = new Set<string>(['completed', 'step-limit', 'runtime-error'])
const MAX_LOGS = 200

interface ProgramPayload {
  kind: 'ok' | 'worker-error'
  actions: PuzzleAction[]
  logs: string[]
  durationMs: number
  stop: 'completed' | 'step-limit' | 'runtime-error'
  error?: string
}

/**
 * Runs one puzzle program on Piston, then replays its action log with the
 * authoritative engine. The sandbox only produces an action log; the trace and
 * checks are rebuilt here, so a forged log is rejected instead of trusted.
 */
export async function runPuzzle(
  puzzle: RunnablePuzzle,
  code: string,
): Promise<PuzzleRunResult> {
  const startedAt = Date.now()
  const language = getLanguageRunner(puzzle.language)
  const transpiled = language.transpile(code)

  if (!transpiled.ok) {
    return {
      kind: 'compile-error',
      cases: [],
      logs: [],
      durationMs: Date.now() - startedAt,
      trace: [],
      error: transpiled.error,
    }
  }

  const program = buildPuzzleProgram({ runtime: puzzle, code: transpiled.code })
  const execution = await executeInPiston({
    language: language.pistonLanguage,
    version: language.pistonVersion,
    files: [{ name: language.fileName, content: program }],
  })

  return parseExecution(puzzle, execution, Date.now() - startedAt)
}

function parseExecution(
  puzzle: PuzzleRuntime,
  execution: PistonExecution,
  fallbackDurationMs: number,
): PuzzleRunResult {
  const durationMs = execution.wallTimeMs || fallbackDurationMs

  if (execution.signal) {
    const timedOut = execution.signal === 'SIGKILL'
    return {
      kind: timedOut ? 'timeout' : 'worker-error',
      cases: [],
      logs: [],
      durationMs,
      trace: [],
      error: timedOut
        ? 'Execution exceeded the time limit. Is there an infinite loop?'
        : `Execution failed with signal ${execution.signal}.${execution.stderr ? `\n${execution.stderr}` : ''}`,
    }
  }

  const markerIndex = execution.stdout.lastIndexOf(PUZZLE_RESULT_MARKER)
  if (markerIndex === -1) {
    const detail = (execution.stderr || execution.stdout).trim().slice(0, 800)
    return {
      kind: 'worker-error',
      cases: [],
      logs: [],
      durationMs,
      trace: [],
      error: detail
        ? `The sandbox did not return a result:\n${detail}`
        : 'The sandbox did not return a result.',
    }
  }

  const line = execution.stdout.slice(markerIndex + PUZZLE_RESULT_MARKER.length).split('\n', 1)[0]
  const payload = parsePayload(line)
  if (!payload) {
    return {
      kind: 'worker-error',
      cases: [],
      logs: [],
      durationMs,
      trace: [],
      error:
        'The sandbox result could not be read. It may have exceeded the output limit configured for the execution service.',
    }
  }

  if (payload.kind === 'worker-error') {
    return {
      kind: 'worker-error',
      cases: [],
      logs: payload.logs,
      durationMs: payload.durationMs,
      trace: [],
      ...(payload.error === undefined ? {} : { error: payload.error }),
    }
  }

  try {
    const { trace, checks } = replayPuzzle(puzzle, payload.actions, payload.stop, payload.error)
    return {
      kind: 'ok',
      cases: checks,
      logs: payload.logs,
      durationMs: payload.durationMs,
      trace,
    }
  } catch (error) {
    return {
      kind: 'worker-error',
      cases: [],
      logs: payload.logs,
      durationMs: payload.durationMs,
      trace: [],
      error: error instanceof Error ? error.message : String(error),
    }
  }
}

function parsePayload(input: string): ProgramPayload | null {
  let value: unknown
  try {
    value = JSON.parse(input)
  } catch {
    return null
  }
  if (typeof value !== 'object' || value === null) return null

  const candidate = value as Record<string, unknown>
  if (candidate.kind !== 'ok' && candidate.kind !== 'worker-error') return null
  if (!Array.isArray(candidate.actions)) return null
  if (!candidate.actions.every((action) => typeof action === 'string' && KNOWN_ACTIONS.has(action))) {
    return null
  }
  if (!Array.isArray(candidate.logs) || !candidate.logs.every((log) => typeof log === 'string')) {
    return null
  }
  if (typeof candidate.durationMs !== 'number' || !Number.isFinite(candidate.durationMs)) return null
  if (typeof candidate.stop !== 'string' || !KNOWN_STOPS.has(candidate.stop)) return null
  if (candidate.error !== undefined && typeof candidate.error !== 'string') return null

  return {
    kind: candidate.kind,
    actions: candidate.actions as PuzzleAction[],
    logs: candidate.logs.slice(-MAX_LOGS),
    durationMs: candidate.durationMs,
    stop: candidate.stop as ProgramPayload['stop'],
    ...(typeof candidate.error === 'string' ? { error: candidate.error } : {}),
  }
}
