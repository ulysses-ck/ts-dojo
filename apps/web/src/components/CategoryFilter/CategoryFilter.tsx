import { EXERCISE_CATEGORIES, type ExerciseCategory, type ExerciseSummary } from '@ts-dojo/shared'
import { useI18n } from '../../i18n'
import styles from './CategoryFilter.module.css'

interface CategoryFilterProps {
  exercises: ExerciseSummary[]
  active: ExerciseCategory | 'all'
  onChange: (category: ExerciseCategory | 'all') => void
}

export function CategoryFilter({ exercises, active, onChange }: CategoryFilterProps) {
  const { t } = useI18n()
  const counts = new Map<ExerciseCategory, number>()
  for (const exercise of exercises) {
    counts.set(exercise.category, (counts.get(exercise.category) ?? 0) + 1)
  }
  const present = EXERCISE_CATEGORIES.filter((category) => counts.has(category))

  return (
    <div className={styles.filter} role="group" aria-label={t.home.categoryFilter}>
      <button
        type="button"
        className={`${styles.chip}${active === 'all' ? ` ${styles.active}` : ''}`}
        aria-pressed={active === 'all'}
        onClick={() => onChange('all')}
      >
        {t.home.allCategories}
        <span className={styles.count}>{exercises.length}</span>
      </button>

      {present.map((category) => (
        <button
          key={category}
          type="button"
          className={`${styles.chip}${active === category ? ` ${styles.active}` : ''}`}
          aria-pressed={active === category}
          onClick={() => onChange(category)}
        >
          {t.categories[category]}
          <span className={styles.count}>{counts.get(category)}</span>
        </button>
      ))}
    </div>
  )
}
