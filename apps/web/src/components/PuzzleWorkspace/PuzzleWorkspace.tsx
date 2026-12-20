import { useState } from 'react'
import type { PuzzleDetail, PuzzleSummary } from '@ts-dojo/shared'
import { usePuzzleDraft } from '../../hooks/use-puzzle-draft'
import { usePuzzleRunner } from '../../hooks/use-puzzle-runner'
import { useSidebarCollapsed } from '../../hooks/use-sidebar-collapsed'
import { useTargetSubmissions } from '../../hooks/use-target-submissions'
import { useWorkspacePanel } from '../../hooks/use-workspace-panel'
import { useI18n } from '../../i18n'
import { puzzleDeclarations } from '../../lib/puzzle-declarations'
import { getPuzzleProgress, usePuzzleProgress } from '../../lib/puzzle-progress'
import { CodeEditor } from '../CodeEditor/CodeEditor'
import { PuzzleBoard } from '../PuzzleBoard/PuzzleBoard'
import { PuzzleSidebar } from '../PuzzleSidebar/PuzzleSidebar'
import { PuzzleStatementPanel } from '../PuzzleStatementPanel/PuzzleStatementPanel'
import { ResultsPanel } from '../ResultsPanel/ResultsPanel'
import { SubmissionHistory } from '../SubmissionHistory/SubmissionHistory'
import { PuzzleToolbar } from './PuzzleToolbar'
import styles from './PuzzleWorkspace.module.css'

interface PuzzleWorkspaceProps {
  puzzle: PuzzleDetail
  all: PuzzleSummary[]
}

export function PuzzleWorkspace({ puzzle, all }: PuzzleWorkspaceProps) {
  const { t } = useI18n()
  const progress = usePuzzleProgress()
  const [code, setCode] = useState(
    () => getPuzzleProgress()[puzzle.id]?.code ?? puzzle.starter,
  )
  const [isStatementOpen, setIsStatementOpen] = useState(true)
  const [focusMode, setFocusMode] = useState(false)
  const { panel, openResults, toggleResults, toggleHistory, close } = useWorkspacePanel()
  const submissions = useTargetSubmissions({
    targetKind: 'puzzle',
    targetId: puzzle.id,
    enabled: panel === 'history',
  })
  const { collapsed, toggle: toggleSidebar } = useSidebarCollapsed()
  const isSolved = progress[puzzle.id]?.solved ?? false
  const { result, isRunning, mode, error, runProgram, submitSolution, clearResult } =
    usePuzzleRunner({ puzzle, code, onRunStart: openResults })
  const isSubmitting = mode === 'submit'

  usePuzzleDraft(puzzle.id, code)

  const solvedIds = new Set(
    all.filter((item) => progress[item.id]?.solved).map((item) => item.id),
  )

  function handleReset() {
    if (!window.confirm(t.puzzles.resetConfirm)) return
    setCode(puzzle.starter)
    clearResult()
  }

  function handleSolution() {
    if (!puzzle.solution) return
    if (!window.confirm(t.puzzles.solutionConfirm)) return
    setCode(puzzle.solution)
    clearResult()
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
        <PuzzleSidebar
          puzzles={all}
          activeId={puzzle.id}
          solvedIds={solvedIds}
          collapsed={collapsed}
          onToggle={toggleSidebar}
        />
      )}

      <div className={styles.main}>
        {!focusMode && (
          <div className={styles.statementArea}>
            <PuzzleStatementPanel
              puzzle={puzzle}
              isOpen={isStatementOpen}
              onToggle={() => setIsStatementOpen((open) => !open)}
            />
          </div>
        )}

        <section className={styles.editorPane}>
          <PuzzleToolbar
            isSolved={isSolved}
            hasSolution={Boolean(puzzle.solution)}
            isRunning={isRunning}
            isSubmitting={isSubmitting}
            resultsOpen={panel === 'results'}
            historyOpen={panel === 'history'}
            focusMode={focusMode}
            onToggleResults={toggleResults}
            onToggleHistory={toggleHistory}
            onToggleFocus={() => setFocusMode((value) => !value)}
            onReset={handleReset}
            onSolution={handleSolution}
            onRun={() => void runProgram()}
            onSubmit={() => void submitSolution()}
          />

          {error && (
            <p className={styles.runError} role="alert">
              <span className={styles.runErrorLabel}>{t.puzzles.submitError}</span>
              {error}
            </p>
          )}

          <CodeEditor
            value={code}
            path={`${puzzle.id}.ts`}
            onChange={setCode}
            onRun={() => void runProgram()}
            extraLib={puzzleDeclarations(puzzle)}
            ariaLabel={t.puzzles.editorAria}
            loadingLabel={t.puzzles.editorLoading}
          />
        </section>

        <div className={`${styles.rail}${panel !== null ? ` ${styles.hasPanel}` : ''}`}>
          <div className={styles.boardArea}>
            <PuzzleBoard
              runtime={puzzle}
              trace={result?.trace ?? []}
              title={puzzle.title}
            />
          </div>

          {panel !== null && (
            <div className={styles.panelArea}>
              {panel === 'results' && (
                <ResultsPanel
                  result={result}
                  isRunning={isRunning}
                  totalTests={puzzle.checkCount}
                  challenge={false}
                  scope="puzzle"
                />
              )}

              {panel === 'history' && (
                <SubmissionHistory
                  state={submissions}
                  onRestore={handleRestore}
                  scope="puzzle"
                />
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
