import type { ExerciseSummary } from '@ts-dojo/shared'
import { useI18n } from '../../i18n'
import type { SolvedFilter } from '../../lib/catalog'
import styles from './SolvedFilter.module.css'

interface SolvedFilterProps {
  exercises: ExerciseSummary[]
  solvedIds: ReadonlySet<string>
  active: SolvedFilter
  onChange: (status: SolvedFilter) => void
}

export function SolvedFilter({ exercises, solvedIds, active, onChange }: SolvedFilterProps) {
  const { t } = useI18n()
  const solved = exercises.filter((exercise) => solvedIds.has(exercise.id)).length
  const options: Array<{ value: SolvedFilter; label: string; count: number }> = [
    { value: 'all', label: t.home.allStatuses, count: exercises.length },
    { value: 'unsolved', label: t.home.unsolved, count: exercises.length - solved },
    { value: 'solved', label: t.home.solved, count: solved },
  ]

  return (
    <div className={styles.filter} role="group" aria-label={t.home.statusFilter}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={`${styles.chip}${active === option.value ? ` ${styles.active}` : ''}`}
          aria-pressed={active === option.value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
          <span className={styles.count}>{option.count}</span>
        </button>
      ))}
    </div>
  )
}
