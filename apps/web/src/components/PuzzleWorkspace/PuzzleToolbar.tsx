import { useI18n } from '../../i18n'
import { Button } from '../ui/Button/Button'
import { SolvedBadge } from '../ui/SolvedBadge/SolvedBadge'
import styles from './PuzzleToolbar.module.css'

interface PuzzleToolbarProps {
  isSolved: boolean
  hasSolution: boolean
  isRunning: boolean
  isSubmitting: boolean
  resultsOpen: boolean
  historyOpen: boolean
  focusMode: boolean
  onToggleResults: () => void
  onToggleHistory: () => void
  onToggleFocus: () => void
  onReset: () => void
  onSolution: () => void
  onRun: () => void
  onSubmit: () => void
}

export function PuzzleToolbar({
  isSolved,
  hasSolution,
  isRunning,
  isSubmitting,
  resultsOpen,
  historyOpen,
  focusMode,
  onToggleResults,
  onToggleHistory,
  onToggleFocus,
  onReset,
  onSolution,
  onRun,
  onSubmit,
}: PuzzleToolbarProps) {
  const { t } = useI18n()
  const busy = isRunning || isSubmitting

  return (
    <div className={styles.toolbar}>
      <span className={styles.file}>
        <span className={styles.fileDot} aria-hidden="true" />
        {t.puzzles.editorFile}
      </span>

      <div className={styles.actions}>
        {isSolved && <SolvedBadge label={t.puzzles.solved} compact />}
        <Button
          variant="ghost"
          onClick={onToggleResults}
          aria-pressed={resultsOpen}
          aria-label={resultsOpen ? t.results.hide : t.results.show}
          title={resultsOpen ? t.results.hide : t.results.show}
        >
          {t.results.title}
        </Button>
        <Button
          variant="ghost"
          onClick={onToggleHistory}
          aria-pressed={historyOpen}
          aria-label={historyOpen ? t.history.hide : t.history.show}
          title={historyOpen ? t.history.hide : t.history.show}
        >
          {t.history.title}
        </Button>
        <Button
          variant="ghost"
          onClick={onToggleFocus}
          aria-pressed={focusMode}
          aria-label={focusMode ? t.puzzles.exitFocus : t.puzzles.focus}
          title={focusMode ? t.puzzles.exitFocus : t.puzzles.focus}
        >
          {focusMode ? t.puzzles.exitFocus : t.puzzles.focus}
        </Button>
        <Button variant="ghost" onClick={onReset}>
          {t.puzzles.reset}
        </Button>
        <Button
          variant="ghost"
          onClick={onSolution}
          disabled={!hasSolution}
          title={hasSolution ? undefined : t.puzzles.noSolution}
        >
          {t.puzzles.solution}
        </Button>
        <Button
          variant="ghost"
          onClick={onRun}
          disabled={busy}
          shortcut={t.puzzles.runShortcut}
        >
          {isRunning && !isSubmitting ? t.puzzles.running : t.puzzles.run}
        </Button>
        <Button variant="primary" onClick={onSubmit} disabled={busy}>
          {isSubmitting ? t.puzzles.submitting : t.puzzles.submit}
        </Button>
      </div>
    </div>
  )
}
