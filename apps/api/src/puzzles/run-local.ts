import { execFileSync } from 'node:child_process'
import type { PuzzleAction, PuzzleRunResult, PuzzleRuntime } from '@ts-dojo/shared'
import { transpileTypeScript } from '../runner/transpile'
import { PUZZLE_RESULT_MARKER, replayPuzzle } from './engine'
import type { PuzzleProgramResult } from './engine'
import { buildPuzzleProgram } from './program'

export interface RunPuzzleLocallyOptions {
  timeoutMs?: number
}

const MAX_BUFFER = 5 * 1024 * 1024
const DEFAULT_TIMEOUT_MS = 5000

function now(): number {
  return Date.now()
}

function emptyResult(
  kind: 'compile-error' | 'timeout' | 'worker-error',
  durationMs: number,
  error?: string,
): PuzzleRunResult {
  return {
    kind,
    cases: [],
    logs: [],
    durationMs,
    trace: [],
    ...(error === undefined ? {} : { error }),
  }
}

function isTimeout(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false
  const candidate = error as { code?: unknown; signal?: unknown }
  return candidate.code === 'ETIMEDOUT' || candidate.signal === 'SIGTERM'
}

function parsePayload(stdout: string): PuzzleProgramResult | undefined {
  const index = stdout.lastIndexOf(PUZZLE_RESULT_MARKER)
  if (index === -1) return undefined
  const line = stdout.slice(index + PUZZLE_RESULT_MARKER.length).split('\n')[0]
  try {
    return JSON.parse(line) as PuzzleProgramResult
  } catch {
    return undefined
  }
}

/**
 * Runs one puzzle program through a Node child process and replays its action
 * log. Used for seeding and tests only; learner code goes through Piston.
 */
export function runPuzzleLocally(
  runtime: PuzzleRuntime,
  code: string,
  options: RunPuzzleLocallyOptions = {},
): PuzzleRunResult {
  const startedAt = now()
  const transpiled = transpileTypeScript(code)
  if (!transpiled.ok) {
    return emptyResult('compile-error', now() - startedAt, transpiled.error)
  }

  let stdout: string
  try {
    stdout = execFileSync(process.execPath, ['-e', buildPuzzleProgram({ runtime, code: transpiled.code })], {
      encoding: 'utf8',
      timeout: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
      maxBuffer: MAX_BUFFER,
    })
  } catch (error) {
    if (isTimeout(error)) {
      return emptyResult('timeout', now() - startedAt)
    }
    const message = error instanceof Error ? error.message : String(error)
    return emptyResult('worker-error', now() - startedAt, message)
  }

  const payload = parsePayload(stdout)
  if (!payload) {
    return emptyResult('worker-error', now() - startedAt, 'The puzzle program returned no result.')
  }

  if (payload.kind === 'worker-error') {
    return emptyResult('worker-error', payload.durationMs, payload.error)
  }

  try {
    const { trace, checks } = replayPuzzle(
      runtime,
      payload.actions as PuzzleAction[],
      payload.stop,
      payload.error,
    )
    return {
      kind: 'ok',
      cases: checks,
      logs: payload.logs,
      durationMs: payload.durationMs,
      trace,
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return emptyResult('worker-error', payload.durationMs, message)
  }
}
