import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import type { ExerciseDetail, RunResult, Submission } from '@ts-dojo/shared'
import { createExerciseSubmission, runExerciseCode } from '../lib/api'
import { markSolved } from '../lib/progress'

type RunMode = 'run' | 'submit'

interface UseExerciseRunnerArgs {
  exercise: ExerciseDetail
  code: string
  challengeActive: boolean
  /** Called when a run starts, including runs triggered by the keyboard shortcut. */
  onRunStart?: () => void
}

/** A submission stores what the Results panel needs; logs are not persisted. */
function toRunResult(submission: Submission): RunResult {
  return {
    kind: submission.kind,
    cases: submission.cases,
    logs: [],
    durationMs: submission.durationMs,
    ...(submission.error ? { error: submission.error } : {}),
    ...(submission.challenge && submission.status === 'passed'
      ? { revealed: true }
      : {}),
  }
}

/**
 * Runs or submits the current draft, records the result, marks the exercise
 * solved when every case passes, and binds Ctrl/Cmd + Enter to a test run.
 */
export function useExerciseRunner({
  exercise,
  code,
  challengeActive,
  onRunStart,
}: UseExerciseRunnerArgs) {
  const router = useRouter()
  const [result, setResult] = useState<RunResult | null>(null)
  const [isRunning, setIsRunning] = useState(false)
  const [mode, setMode] = useState<RunMode | null>(null)
  const [error, setError] = useState<string | null>(null)
  const isRunningRef = useRef(false)
  const codeRef = useRef(code)
  const onRunStartRef = useRef(onRunStart)
  codeRef.current = code
  onRunStartRef.current = onRunStart

  const execute = useCallback(
    async (nextMode: RunMode) => {
      if (isRunningRef.current) return
      isRunningRef.current = true
      setIsRunning(true)
      setMode(nextMode)
      setError(null)
      onRunStartRef.current?.()

      try {
        const next =
          nextMode === 'submit'
            ? toRunResult(
                await createExerciseSubmission(
                  exercise.id,
                  codeRef.current,
                  challengeActive,
                ),
              )
            : await runExerciseCode(exercise.id, codeRef.current, challengeActive)
        setResult(next)

        const allPassed =
          next.kind === 'ok' &&
          next.cases.length === exercise.testCount &&
          next.cases.every((test) => test.status === 'pass')

        if (allPassed) {
          markSolved(exercise.id, true)
          // A challenge run reveals the solution: fetch the detail again without
          // the flag so the workspace can show it.
          if (challengeActive) void router.invalidate()
        }
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : String(caught))
      } finally {
        isRunningRef.current = false
        setIsRunning(false)
        setMode(null)
      }
    },
    [challengeActive, exercise, router],
  )

  const runTests = useCallback(() => execute('run'), [execute])
  const submitSolution = useCallback(() => execute('submit'), [execute])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
        event.preventDefault()
        void runTests()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [runTests])

  const clearResult = useCallback(() => {
    setResult(null)
    setError(null)
  }, [])

  return { result, isRunning, mode, error, runTests, submitSolution, clearResult }
}
