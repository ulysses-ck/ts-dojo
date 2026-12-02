import { createFileRoute, notFound, useRouter } from '@tanstack/react-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { CodeEditor } from '../../components/CodeEditor'
import { ExerciseSidebar } from '../../components/ExerciseSidebar'
import { NotFound } from '../../components/NotFound'
import { ResultsPanel } from '../../components/ResultsPanel'
import { StatementPanel } from '../../components/StatementPanel'
import type { ExerciseDetail, ExerciseSummary, RunResult } from '@ts-dojo/shared'
import { useI18n } from '../../i18n'
import { ApiRequestError, getExercise, listExercises, runExerciseCode } from '../../lib/api'
import {
  getProgress,
  markSolved,
  saveDraft,
  setChallenge,
  useProgress,
} from '../../lib/progress'

export const Route = createFileRoute('/exercises/$exerciseId')({
  loader: async ({ params }) => {
    const saved = getProgress()[params.exerciseId]
    const challenge = Boolean(saved?.challenge) && !saved?.solved

    const exercise = await getExercise(params.exerciseId, challenge).catch((error: unknown) => {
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
  const SIDEBAR_KEY = 'ts-dojo:sidebar-compact'
  function useSidebarCollapsed() {
    const [collapsed, setCollapsed] = useState(() => {
      try {
        return localStorage.getItem(SIDEBAR_KEY) === '1'
      } catch {
        return false
      }
    })

    const toggle = useCallback(() => {
      setCollapsed((value) => {
        const next = !value
        try {
          localStorage.setItem(SIDEBAR_KEY, next ? '1' : '0')
        } catch {
          // ignorar: solo no se persiste
        }
        return next
      })
    }, [])

    return [collapsed, toggle] as const
  }

  const { t } = useI18n()
  const router = useRouter()
  const progress = useProgress()
  const [code, setCode] = useState(() => getProgress()[exercise.id]?.code ?? exercise.starter)
  const [result, setResult] = useState<RunResult | null>(null)
  const [isRunning, setIsRunning] = useState(false)
  const [isStatementOpen, setIsStatementOpen] = useState(true)
  const [isSidebarCollapsed, toggleSidebar] = useSidebarCollapsed()

  const isSolved = Boolean(progress[exercise.id]?.solved)
  const challengeFlag = Boolean(progress[exercise.id]?.challenge)
  const challengeActive = challengeFlag && !isSolved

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

  function handleReset() {
    if (!window.confirm(t.exercise.resetConfirm)) return
    setCode(exercise.starter)
    setResult(null)
  }

  function handleSolution() {
    if (challengeActive || !exercise.solution) return
    if (!window.confirm(t.exercise.solutionConfirm)) return
    setCode(exercise.solution)
    setResult(null)
  }

  function handleChallengeToggle() {
    if (isSolved) return
    setChallenge(exercise.id, !challengeFlag)
    setResult(null)
    void router.invalidate()
  }

  

  return (
    <div className={`workspace-page${isSidebarCollapsed ? ' workspace-page--compact' : ''}`}>
      <ExerciseSidebar 
       exercises={all}
       activeId={exercise.id}
       solvedIds={solvedIds}
       collapsed={isSidebarCollapsed}
       onToggle={toggleSidebar}
       />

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
                {isSolved && (
                  <span className="solved-badge solved-badge--compact">
                    <span aria-hidden="true">✓</span> {t.exercise.solved}
                  </span>
                )}
                <button
                  type="button"
                  className={`button button--ghost challenge-toggle${challengeFlag ? ' is-active' : ''}`}
                  onClick={handleChallengeToggle}
                  aria-pressed={challengeFlag}
                  disabled={isSolved}
                  title={isSolved ? t.exercise.challengeSolved : t.exercise.challengeHint}
                >
                  <span className="challenge-toggle__dot" aria-hidden="true" />
                  {t.exercise.challenge}
                </button>
                <button type="button" className="button button--ghost" onClick={handleReset}>
                  {t.exercise.reset}
                </button>
                {!challengeActive && (
                  <button
                    type="button"
                    className="button button--ghost"
                    onClick={handleSolution}
                    disabled={!exercise.solution}
                    title={exercise.solution ? undefined : t.exercise.noSolution}
                  >
                    {t.exercise.solution}
                  </button>
                )}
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
            challenge={challengeActive}
          />
        </div>
      </div>
    </div>
  )
}
