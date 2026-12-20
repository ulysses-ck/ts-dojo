import { useCallback, useEffect, useRef, useState } from 'react'
import type { PuzzleDetail, PuzzleRunResult, PuzzleSubmitResponse } from '@ts-dojo/shared'
import { createPuzzleSubmission, runPuzzleCode } from '../lib/api'
import { markPuzzleSolved } from '../lib/puzzle-progress'

type PuzzleRunMode = 'run' | 'submit'

interface UsePuzzleRunnerArgs {
  puzzle: PuzzleDetail
  code: string
  /** Called when a run starts, including runs triggered by the keyboard shortcut. */
  onRunStart?: () => void
}

/** A submission stores the checks and trace but never persisted console logs. */
function toRunResult(response: PuzzleSubmitResponse): PuzzleRunResult {
  const { submission, trace } = response
  return {
    kind: submission.kind,
    cases: submission.cases,
    logs: [],
    durationMs: submission.durationMs,
    ...(submission.error ? { error: submission.error } : {}),
    trace,
  }
}

function passedEveryCheck(result: PuzzleRunResult): boolean {
  return (
    result.kind === 'ok' &&
    result.cases.length > 0 &&
    result.cases.every((check) => check.status === 'pass')
  )
}

/**
 * Runs or submits the current puzzle program, keeps the authoritative trace and
 * marks the puzzle solved when every check passes. Ctrl/Cmd + Enter triggers a
 * run from anywhere in the workspace.
 */
export function usePuzzleRunner({ puzzle, code, onRunStart }: UsePuzzleRunnerArgs) {
  const [result, setResult] = useState<PuzzleRunResult | null>(null)
  const [isRunning, setIsRunning] = useState(false)
  const [mode, setMode] = useState<PuzzleRunMode | null>(null)
  const [error, setError] = useState<string | null>(null)
  const isRunningRef = useRef(false)
  const codeRef = useRef(code)
  const onRunStartRef = useRef(onRunStart)
  codeRef.current = code
  onRunStartRef.current = onRunStart

  const execute = useCallback(
    async (nextMode: PuzzleRunMode) => {
      if (isRunningRef.current) return
      isRunningRef.current = true
      setIsRunning(true)
      setMode(nextMode)
      setError(null)
      onRunStartRef.current?.()

      try {
        const next =
          nextMode === 'submit'
            ? toRunResult(await createPuzzleSubmission(puzzle.id, codeRef.current))
            : await runPuzzleCode(puzzle.id, codeRef.current)
        setResult(next)

        if (passedEveryCheck(next)) markPuzzleSolved(puzzle.id, true)
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : String(caught))
      } finally {
        isRunningRef.current = false
        setIsRunning(false)
        setMode(null)
      }
    },
    [puzzle.id],
  )

  const runProgram = useCallback(() => execute('run'), [execute])
  const submitSolution = useCallback(() => execute('submit'), [execute])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
        event.preventDefault()
        void runProgram()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [runProgram])

  const clearResult = useCallback(() => {
    setResult(null)
    setError(null)
  }, [])

  return { result, isRunning, mode, error, runProgram, submitSolution, clearResult }
}
