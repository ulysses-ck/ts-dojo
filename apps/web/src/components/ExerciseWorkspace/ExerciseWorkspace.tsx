import { useState } from 'react'
import type { ExerciseDetail, ExerciseSummary } from '@ts-dojo/shared'
import { useChallengeMode } from '../../hooks/use-challenge-mode'
import { useDraft } from '../../hooks/use-draft'
import { useExerciseRunner } from '../../hooks/use-exercise-runner'
import { useExerciseSubmissions } from '../../hooks/use-exercise-submissions'
import { useWorkspacePanel } from '../../hooks/use-workspace-panel'
import { useSidebarCollapsed } from '../../hooks/use-sidebar-collapsed'
import { useI18n } from '../../i18n'
import { getProgress, useProgress } from '../../lib/progress'
import { CodeEditor } from '../CodeEditor/CodeEditor'
import { ExerciseSidebar } from '../ExerciseSidebar/ExerciseSidebar'
import { ResultsPanel } from '../ResultsPanel/ResultsPanel'
import { StatementPanel } from '../StatementPanel/StatementPanel'
import { SubmissionHistory } from '../SubmissionHistory/SubmissionHistory'
import { EditorToolbar } from './EditorToolbar'
import styles from './ExerciseWorkspace.module.css'

interface ExerciseWorkspaceProps {
  exercise: ExerciseDetail
  all: ExerciseSummary[]
}

export function ExerciseWorkspace({ exercise, all }: ExerciseWorkspaceProps) {
  const { t } = useI18n()
  const progress = useProgress()
  const [code, setCode] = useState(() => getProgress()[exercise.id]?.code ?? exercise.starter)
  const [isStatementOpen, setIsStatementOpen] = useState(true)
  const [focusMode, setFocusMode] = useState(false)
  const { panel, openResults, toggleResults, toggleHistory, close } =
    useWorkspacePanel()
  const submissions = useExerciseSubmissions(exercise.id, {
    enabled: panel === 'history',
  })
  const { collapsed, toggle: toggleSidebar } = useSidebarCollapsed()
  const {
    flag: challengeFlag,
    solved: isSolved,
    active: challengeActive,
    toggle: toggleChallenge,
  } = useChallengeMode(exercise.id)
  const { result, isRunning, mode, error, runTests, submitSolution, clearResult } =
    useExerciseRunner({
      exercise,
      code,
      challengeActive,
      onRunStart: openResults,
    })
  const isSubmitting = mode === 'submit'

  useDraft(exercise.id, code)

  const solvedIds = new Set(
    all.filter((item) => progress[item.id]?.solved).map((item) => item.id),
  )

  function handleReset() {
    if (!window.confirm(t.exercise.resetConfirm)) return
    setCode(exercise.starter)
    clearResult()
  }

  function handleSolution() {
    if (challengeActive || !exercise.solution) return
    if (!window.confirm(t.exercise.solutionConfirm)) return
    setCode(exercise.solution)
    clearResult()
  }

  function handleChallengeToggle() {
    if (isSolved) return
    clearResult()
    toggleChallenge()
  }

  function handleRestore(nextCode: string) {
    setCode(nextCode)
    clearResult()
    close()
  }

  return (
    <div
      className={`${styles.workspace}${collapsed && !focusMode ? ` ${styles.compact}` : ''}${
        focusMode ? ` ${styles.focus}` : ''
      }`}
    >
      {!focusMode && (
        <ExerciseSidebar
          exercises={all}
          activeId={exercise.id}
          solvedIds={solvedIds}
          collapsed={collapsed}
          onToggle={toggleSidebar}
        />
      )}

      <div className={`${styles.main}${panel === null ? ` ${styles.noResults}` : ''}`}>
        {!focusMode && (
          <div className={styles.statementArea}>
            <StatementPanel
              exercise={exercise}
              isOpen={isStatementOpen}
              onToggle={() => setIsStatementOpen((open) => !open)}
            />
          </div>
        )}

        <section className={styles.editorPane}>
          <EditorToolbar
            isSolved={isSolved}
            challengeFlag={challengeFlag}
            challengeActive={challengeActive}
            hasSolution={Boolean(exercise.solution)}
            isRunning={isRunning}
            isSubmitting={isSubmitting}
            resultsOpen={panel === 'results'}
            historyOpen={panel === 'history'}
            focusMode={focusMode}
            onToggleChallenge={handleChallengeToggle}
            onToggleResults={toggleResults}
            onToggleHistory={toggleHistory}
            onToggleFocus={() => setFocusMode((value) => !value)}
            onReset={handleReset}
            onSolution={handleSolution}
            onRun={() => void runTests()}
            onSubmit={() => void submitSolution()}
          />

          {error && (
            <p className={styles.runError} role="alert">
              <span className={styles.runErrorLabel}>{t.exercise.submitError}</span>
              {error}
            </p>
          )}

          <CodeEditor
            value={code}
            path={`${exercise.id}.ts`}
            onChange={setCode}
            onRun={() => void runTests()}
          />
        </section>

        {panel !== null && (
          <div className={styles.rail}>
            {panel === 'results' && (
              <ResultsPanel
                result={result}
                isRunning={isRunning}
                totalTests={exercise.testCount}
                challenge={challengeActive}
              />
            )}

            {panel === 'history' && (
              <SubmissionHistory state={submissions} onRestore={handleRestore} />
            )}
          </div>
        )}
      </div>
    </div>
  )
}
