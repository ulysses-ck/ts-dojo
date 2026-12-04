import { useState } from 'react'
import type { ExerciseDetail, ExerciseSummary } from '@ts-dojo/shared'
import { useChallengeMode } from '../../hooks/use-challenge-mode'
import { useDraft } from '../../hooks/use-draft'
import { useExerciseRunner } from '../../hooks/use-exercise-runner'
import { useSidebarCollapsed } from '../../hooks/use-sidebar-collapsed'
import { useI18n } from '../../i18n'
import { getProgress, useProgress } from '../../lib/progress'
import { CodeEditor } from '../CodeEditor/CodeEditor'
import { ExerciseSidebar } from '../ExerciseSidebar/ExerciseSidebar'
import { ResultsPanel } from '../ResultsPanel/ResultsPanel'
import { StatementPanel } from '../StatementPanel/StatementPanel'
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
  const { collapsed, toggle: toggleSidebar } = useSidebarCollapsed()
  const {
    flag: challengeFlag,
    solved: isSolved,
    active: challengeActive,
    toggle: toggleChallenge,
  } = useChallengeMode(exercise.id)
  const { result, isRunning, runTests, clearResult } = useExerciseRunner({
    exercise,
    code,
    challengeActive,
  })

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

  return (
    <div className={`${styles.workspace}${collapsed ? ` ${styles.compact}` : ''}`}>
      <ExerciseSidebar
        exercises={all}
        activeId={exercise.id}
        solvedIds={solvedIds}
        collapsed={collapsed}
        onToggle={toggleSidebar}
      />

      <div className={styles.main}>
        <StatementPanel
          exercise={exercise}
          isOpen={isStatementOpen}
          onToggle={() => setIsStatementOpen((open) => !open)}
        />

        <div className={styles.grid}>
          <section className={styles.editorPane}>
            <EditorToolbar
              isSolved={isSolved}
              challengeFlag={challengeFlag}
              challengeActive={challengeActive}
              hasSolution={Boolean(exercise.solution)}
              isRunning={isRunning}
              onToggleChallenge={handleChallengeToggle}
              onReset={handleReset}
              onSolution={handleSolution}
              onRun={() => void runTests()}
            />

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
