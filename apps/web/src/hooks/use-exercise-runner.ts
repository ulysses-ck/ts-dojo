import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import type { ExerciseDetail, RunResult } from '@ts-dojo/shared'
import { runExerciseCode } from '../lib/api'
import { markSolved } from '../lib/progress'

interface UseExerciseRunnerArgs {
  exercise: ExerciseDetail
  code: string
  challengeActive: boolean
  /** Called when a run starts, including runs triggered by the keyboard shortcut. */
  onRunStart?: () => void
}

/**
 * Runs the current draft, records the result, marks the exercise solved when
 * every case passes, and binds Ctrl/Cmd + Enter.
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
  const isRunningRef = useRef(false)
  const codeRef = useRef(code)
  const onRunStartRef = useRef(onRunStart)
  codeRef.current = code
  onRunStartRef.current = onRunStart

  const runTests = useCallback(async () => {
    if (isRunningRef.current) return
    isRunningRef.current = true
    setIsRunning(true)
    onRunStartRef.current?.()

    try {
      const next = await runExerciseCode(exercise.id, codeRef.current, challengeActive)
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
    } finally {
      isRunningRef.current = false
      setIsRunning(false)
    }
  }, [challengeActive, exercise, router])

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

  const clearResult = useCallback(() => setResult(null), [])

  return { result, isRunning, runTests, clearResult }
}
