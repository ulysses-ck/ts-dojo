import { createFileRoute, notFound } from '@tanstack/react-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { CodeEditor } from '../../components/CodeEditor'
import { ExerciseSidebar } from '../../components/ExerciseSidebar'
import { NotFound } from '../../components/NotFound'
import { ResultsPanel } from '../../components/ResultsPanel'
import { StatementPanel } from '../../components/StatementPanel'
import type { ExerciseDetail, ExerciseSummary, RunResult } from '@ts-dojo/shared'
import { useI18n } from '../../i18n'
import { ApiRequestError, getExercise, listExercises, runExerciseCode } from '../../lib/api'
import { getProgress, markSolved, saveDraft, useProgress } from '../../lib/progress'

export const Route = createFileRoute('/exercises/$exerciseId')({
  loader: async ({ params }) => {
    const exercise = await getExercise(params.exerciseId).catch((error: unknown) => {
      if (error instanceof ApiRequestError && error.status === 404) throw notFound()
      throw error
    })
    const all = await listExercises()

    return { exercise, all }
  },
  component: ExerciseRoute,
  notFoundComponent: NotFound,
})

function ExerciseRoute() {
  const { exercise, all } = Route.useLoaderData()
  return <ExerciseWorkspace key={exercise.id} exercise={exercise} all={all} />
}

function ExerciseWorkspace({
  exercise,
  all,
}: {
  exercise: ExerciseDetail
  all: ExerciseSummary[]
}) {
  const { t } = useI18n()
  const progress = useProgress()
  const [code, setCode] = useState(() => getProgress()[exercise.id]?.code ?? exercise.starter)
  const [result, setResult] = useState<RunResult | null>(null)
  const [isRunning, setIsRunning] = useState(false)
  const [isStatementOpen, setIsStatementOpen] = useState(true)

  const isRunningRef = useRef(false)
  const codeRef = useRef(code)
  codeRef.current = code

  const solvedIds = new Set(
    all.filter((item) => progress[item.id]?.solved).map((item) => item.id),
  )

  useEffect(() => {
    const timer = setTimeout(() => saveDraft(exercise.id, code), 400)
    return () => clearTimeout(timer)
  }, [exercise.id, code])

  const runTests = useCallback(async () => {
    if (isRunningRef.current) return
    isRunningRef.current = true
    setIsRunning(true)

    try {
      const next = await runExerciseCode(exercise.id, codeRef.current)
      setResult(next)

      const allPassed =
        next.kind === 'ok' &&
        next.cases.length === exercise.testCount &&
        next.cases.every((test) => test.status === 'pass')

      if (allPassed) markSolved(exercise.id, true)
    } finally {
      isRunningRef.current = false
      setIsRunning(false)
    }
  }, [exercise])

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

  function handleReset() {
    if (!window.confirm(t.exercise.resetConfirm)) return
    setCode(exercise.starter)
    setResult(null)
  }

  function handleSolution() {
    if (!exercise.solution) return
    if (!window.confirm(t.exercise.solutionConfirm)) return
    setCode(exercise.solution)
    setResult(null)
  }

  return (
    <div className="workspace-page">
      <ExerciseSidebar exercises={all} activeId={exercise.id} solvedIds={solvedIds} />

      <div className="workspace-main">
        <StatementPanel
          exercise={exercise}
          isOpen={isStatementOpen}
          onToggle={() => setIsStatementOpen((open) => !open)}
        />

        <div className="workspace-grid">
          <section className="editor-pane">
            <div className="editor-toolbar">
              <span className="editor-toolbar__file">
                <span className="file-dot" aria-hidden="true" />
                {t.exercise.editorFile}
              </span>

              <div className="editor-toolbar__actions">
                {progress[exercise.id]?.solved && (
                  <span className="solved-badge solved-badge--compact">
                    <span aria-hidden="true">✓</span> {t.exercise.solved}
                  </span>
                )}
                <button type="button" className="button button--ghost" onClick={handleReset}>
                  {t.exercise.reset}
                </button>
                <button
                  type="button"
                  className="button button--ghost"
                  onClick={handleSolution}
                  disabled={!exercise.solution}
                  title={exercise.solution ? undefined : t.exercise.noSolution}
                >
                  {t.exercise.solution}
                </button>
                <button
                  type="button"
                  className="button button--primary"
                  onClick={() => void runTests()}
                  disabled={isRunning}
                >
                  {isRunning ? t.exercise.running : t.exercise.run}
                  <kbd>{t.exercise.runShortcut}</kbd>
                </button>
              </div>
            </div>

            <CodeEditor
              value={code}
              path={`${exercise.id}.ts`}
              onChange={setCode}
              onRun={() => void runTests()}
            />
          </section>

          <ResultsPanel
            result={result}
            isRunning={isRunning}
            totalTests={exercise.testCount}
          />
        </div>
      </div>
    </div>
  )
}
