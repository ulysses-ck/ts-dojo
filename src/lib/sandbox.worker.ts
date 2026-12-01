import { executeSolution } from './run-tests'
import type { RunRequest } from './types'

const ctx = self as unknown as {
  onmessage: ((event: MessageEvent<RunRequest>) => void) | null
  postMessage: (message: unknown) => void
}

ctx.onmessage = (event) => {
  const request = event.data

  executeSolution({
    code: request.code,
    entry: request.entry,
    tests: request.tests,
    onCaseStart: (name) => ctx.postMessage({ type: 'case-start', name }),
  })
    .then((result) => ctx.postMessage({ type: 'done', result }))
    .catch((error: unknown) => {
      ctx.postMessage({
        type: 'done',
        result: {
          kind: 'worker-error',
          cases: [],
          logs: [],
          durationMs: 0,
          error: error instanceof Error ? error.message : String(error),
        },
      })
    })
}
