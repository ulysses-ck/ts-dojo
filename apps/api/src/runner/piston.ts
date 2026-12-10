import { config } from '../config'

export interface PistonFile {
  name: string
  content: string
}

export interface PistonExecution {
  stdout: string
  stderr: string
  signal: string | null
  message: string | null
  wallTimeMs: number
}

interface PistonResponse {
  run?: {
    stdout?: string
    stderr?: string
    signal?: string | null
    message?: string | null
    wall_time?: number
  }
  message?: string
}

export class PistonError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options)
    this.name = 'PistonError'
  }
}

/**
 * Learner-facing copy for a run Piston killed at the time limit. Piston's own
 * message ("Time limit exceeded (wall clock)") is written for tooling, not for
 * someone debugging their first loop.
 */
export const EXECUTION_TIMEOUT_MESSAGE =
  'Your program ran for longer than the time limit, so it was stopped. This usually means a loop never ends — check that every loop can finish.'

/**
 * Sends one file to Piston and returns its raw run output. The harness inside
 * the file prints the structured result; this layer only transports it.
 */
export async function executeInPiston(options: {
  language: string
  version: string
  files: PistonFile[]
  timeoutMs?: number
}): Promise<PistonExecution> {
  const timeoutMs = options.timeoutMs ?? config.runTimeoutMs
  const url = new URL('/api/v2/execute', config.pistonUrl)

  let response: Response
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        language: options.language,
        version: options.version,
        files: options.files,
        run_timeout: timeoutMs,
        run_memory_limit: 256 * 1024 * 1024,
      }),
      signal: AbortSignal.timeout(timeoutMs + 15_000),
    })
  } catch (error) {
    throw new PistonError(
      `The execution service is not reachable at ${config.pistonUrl}. Start it with "docker compose up -d".`,
      { cause: error },
    )
  }

  if (!response.ok) {
    const detail = (await response.text().catch(() => '')).slice(0, 500)
    throw new PistonError(
      `The execution service rejected the run (${response.status})${detail ? `: ${detail}` : '.'}`,
    )
  }

  const payload = (await response.json().catch(() => null)) as PistonResponse | null
  if (!payload?.run) {
    throw new PistonError('The execution service returned an unexpected response.')
  }

  return {
    stdout: payload.run.stdout ?? '',
    stderr: payload.run.stderr ?? '',
    signal: payload.run.signal ?? null,
    message: payload.run.message ?? payload.message ?? null,
    wallTimeMs: payload.run.wall_time ?? 0,
  }
}
