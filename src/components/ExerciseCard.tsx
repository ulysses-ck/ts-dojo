import { Link } from '@tanstack/react-router'
import type { StoredExercise } from '../db/database'
import { useI18n } from '../i18n'
import { LevelBadge } from './LevelBadge'

interface ExerciseCardProps {
  exercise: StoredExercise
  solved: boolean
  onDelete?: (exercise: StoredExercise) => void
}

export function ExerciseCard({ exercise, solved, onDelete }: ExerciseCardProps) {
  const { t } = useI18n()

  return (
    <article className={`exercise-card${solved ? ' is-solved' : ''}`}>
      <Link
        to="/exercises/$exerciseId"
        params={{ exerciseId: exercise.id }}
        className="exercise-card__link"
      >
        <div className="exercise-card__top">
          <LevelBadge level={exercise.level} />
          {solved && (
            <span className="solved-badge">
              <span aria-hidden="true">✓</span> {t.home.solved}
            </span>
          )}
        </div>

        <h3 className="exercise-card__title">{exercise.title}</h3>
        <p className="exercise-card__summary">{exercise.summary}</p>

        <div className="exercise-card__footer">
          <span className="exercise-card__tests">{t.home.testCount(exercise.tests.length)}</span>
          <div className="exercise-card__tags">
            {exercise.origin === 'local' && (
              <span className="tag tag--local">{t.home.imported}</span>
            )}
            {exercise.tags.slice(0, 2).map((tag) => (
              <span key={tag} className="tag">
                {tag}
              </span>
            ))}
          </div>
        </div>
      </Link>

      {exercise.origin === 'local' && onDelete && (
        <button
          type="button"
          className="exercise-card__delete"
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
