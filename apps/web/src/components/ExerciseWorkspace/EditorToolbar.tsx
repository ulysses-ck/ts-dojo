import { useI18n } from '../../i18n'
import { Button } from '../ui/Button/Button'
import { SolvedBadge } from '../ui/SolvedBadge/SolvedBadge'
import styles from './EditorToolbar.module.css'

interface EditorToolbarProps {
  isSolved: boolean
  challengeFlag: boolean
  challengeActive: boolean
  hasSolution: boolean
  isRunning: boolean
  resultsOpen: boolean
  focusMode: boolean
  onToggleChallenge: () => void
  onToggleResults: () => void
  onToggleFocus: () => void
  onReset: () => void
  onSolution: () => void
  onRun: () => void
}

export function EditorToolbar({
  isSolved,
  challengeFlag,
  challengeActive,
  hasSolution,
  isRunning,
  resultsOpen,
  focusMode,
  onToggleChallenge,
  onToggleResults,
  onToggleFocus,
  onReset,
  onSolution,
  onRun,
}: EditorToolbarProps) {
  const { t } = useI18n()

  return (
    <div className={styles.toolbar}>
      <span className={styles.file}>
        <span className={styles.fileDot} aria-hidden="true" />
        {t.exercise.editorFile}
      </span>

      <div className={styles.actions}>
        {isSolved && <SolvedBadge label={t.exercise.solved} compact />}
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
          onClick={onToggleFocus}
          aria-pressed={focusMode}
          aria-label={focusMode ? t.exercise.exitFocus : t.exercise.focus}
          title={focusMode ? t.exercise.exitFocus : t.exercise.focus}
        >
          {focusMode ? t.exercise.exitFocus : t.exercise.focus}
        </Button>
        <Button
          variant="ghost"
          className={challengeFlag ? styles.challengeActive : undefined}
          onClick={onToggleChallenge}
          aria-pressed={challengeFlag}
          disabled={isSolved}
          title={isSolved ? t.exercise.challengeSolved : t.exercise.challengeHint}
        >
          <span className={styles.dot} aria-hidden="true" />
          {t.exercise.challenge}
        </Button>
        <Button variant="ghost" onClick={onReset}>
          {t.exercise.reset}
        </Button>
        {!challengeActive && (
          <Button
            variant="ghost"
            onClick={onSolution}
            disabled={!hasSolution}
            title={hasSolution ? undefined : t.exercise.noSolution}
          >
            {t.exercise.solution}
          </Button>
        )}
        <Button
          variant="primary"
          onClick={onRun}
          disabled={isRunning}
          shortcut={t.exercise.runShortcut}
        >
          {isRunning ? t.exercise.running : t.exercise.run}
        </Button>
      </div>
    </div>
  )
}
