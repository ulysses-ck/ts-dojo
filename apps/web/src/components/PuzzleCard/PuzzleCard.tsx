import { Link } from '@tanstack/react-router'
import type { PuzzleSummary } from '@ts-dojo/shared'
import { useI18n } from '../../i18n'
import { LevelBadge } from '../ui/LevelBadge/LevelBadge'
import { SolvedBadge } from '../ui/SolvedBadge/SolvedBadge'
import { Tag } from '../ui/Tag/Tag'
import styles from './PuzzleCard.module.css'

interface PuzzleCardProps {
  puzzle: PuzzleSummary
  solved: boolean
  onDelete?: (puzzle: PuzzleSummary) => void
}

export function PuzzleCard({ puzzle, solved, onDelete }: PuzzleCardProps) {
  const { t } = useI18n()

  return (
    <article className={`${styles.card}${solved ? ` ${styles.isSolved}` : ''}`}>
      <Link to="/puzzles/$puzzleId" params={{ puzzleId: puzzle.id }} className={styles.link}>
        <div className={styles.top}>
          <div className={styles.badges}>
            <LevelBadge level={puzzle.level} />
          </div>
          {solved && <SolvedBadge label={t.puzzles.solved} />}
        </div>

        <h3 className={styles.title}>{puzzle.title}</h3>
        <p className={styles.summary}>{puzzle.summary}</p>

        <div className={styles.footer}>
          <span className={styles.meta}>
            {t.puzzles.stepLimit(puzzle.stepLimit)} · {t.puzzles.checkCount(puzzle.checkCount)} ·{' '}
            {t.puzzles.objectCount(puzzle.objectCount)}
          </span>
          <div className={styles.tags}>
            {puzzle.origin === 'custom' && <Tag tone="local">{t.puzzles.custom}</Tag>}
            {puzzle.tags.slice(0, 2).map((tag) => (
              <Tag key={tag}>{tag}</Tag>
            ))}
          </div>
        </div>
      </Link>

      {puzzle.origin === 'custom' && onDelete && (
        <button
          type="button"
          className={styles.delete}
          aria-label={t.puzzles.deletePuzzle}
          title={t.puzzles.deletePuzzle}
          onClick={() => onDelete(puzzle)}
        >
          ×
        </button>
      )}
    </article>
  )
}
