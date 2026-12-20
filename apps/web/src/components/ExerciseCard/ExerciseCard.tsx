import { Link } from '@tanstack/react-router'
import type { ExerciseSummary } from '@ts-dojo/shared'
import { useI18n } from '../../i18n'
import { LevelBadge } from '../ui/LevelBadge/LevelBadge'
import { SolvedBadge } from '../ui/SolvedBadge/SolvedBadge'
import { Tag } from '../ui/Tag/Tag'
import styles from './ExerciseCard.module.css'

interface ExerciseCardProps {
  exercise: ExerciseSummary
  solved: boolean
  onDelete?: (exercise: ExerciseSummary) => void
}

export function ExerciseCard({ exercise, solved, onDelete }: ExerciseCardProps) {
  const { t } = useI18n()

  return (
    <article className={`${styles.card}${solved ? ` ${styles.isSolved}` : ''}`}>
      <Link
        to="/exercises/$exerciseId"
        params={{ exerciseId: exercise.id }}
        className={styles.link}
      >
        <div className={styles.top}>
          <div className={styles.badges}>
            <LevelBadge level={exercise.level} />
            <Tag tone="category">{t.categories[exercise.category]}</Tag>
          </div>
          {solved && <SolvedBadge label={t.home.solved} />}
        </div>

        <h3 className={styles.title}>{exercise.title}</h3>
        <p className={styles.summary}>{exercise.summary}</p>

        <div className={styles.footer}>
          <span className={styles.tests}>{t.home.testCount(exercise.testCount)}</span>
          <div className={styles.tags}>
            {exercise.origin === 'custom' && (
              <Tag tone="local">{t.home.custom}</Tag>
            )}
            {exercise.tags.slice(0, 2).map((tag) => (
              <Tag key={tag}>{tag}</Tag>
            ))}
          </div>
        </div>
      </Link>

      {exercise.origin === 'custom' && onDelete && (
        <button
          type="button"
          className={styles.delete}
          aria-label={t.home.deleteExercise}
          title={t.home.deleteExercise}
          onClick={() => onDelete(exercise)}
        >
          ×
        </button>
      )}
    </article>
  )
}
