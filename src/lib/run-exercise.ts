import type { RunResult, TestCase } from './types'

const DEFAULT_TIMEOUT_MS = 4000

interface DoneMessage {
  type: 'done'
  result: RunResult
}

interface CaseStartMessage {
  type: 'case-start'
  name: string
}

/**
 * Runs the exercise in a fresh Web Worker and kills it when it exceeds the time
 * limit, so an infinite loop in user code cannot freeze the UI.
 */
export function runExercise(
  code: string,
  entry: string,
  tests: TestCase[],
  options: { timeoutMs?: number } = {},
): Promise<RunResult> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const startedAt = performance.now()

  return new Promise((resolve) => {
    let worker: Worker

    try {
      worker = new Worker(new URL('./sandbox.worker.ts', import.meta.url), { type: 'module' })
    } catch (error) {
      resolve({
        kind: 'worker-error',
        cases: [],
        logs: [],
        durationMs: performance.now() - startedAt,
        error: `Could not start the sandbox: ${error instanceof Error ? error.message : String(error)}`,
      })
      return
    }

    let settled = false
    let currentCase: string | null = null

    const finish = (result: RunResult) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      worker.terminate()
      resolve(result)
    }

    const timer = setTimeout(() => {
      finish({
        kind: 'timeout',
        cases: [],
        logs: [],
        durationMs: performance.now() - startedAt,
        error: currentCase
          ? `Execution exceeded ${timeoutMs} ms in "${currentCase}". Is there an infinite loop?`
          : `Execution exceeded ${timeoutMs} ms. Is there an infinite loop?`,
      })
    }, timeoutMs)

    worker.onmessage = (event: MessageEvent<DoneMessage | CaseStartMessage>) => {
      const data = event.data
      if (data.type === 'case-start') {
        currentCase = data.name
      } else if (data.type === 'done') {
        finish(data.result)
      }
    }

    worker.onerror = (event) => {
      finish({
        kind: 'worker-error',
        cases: [],
        logs: [],
        durationMs: performance.now() - startedAt,
        error: event.message || 'The sandbox failed unexpectedly.',
      })
    }

    worker.postMessage({ code, entry, tests })
  })
}
