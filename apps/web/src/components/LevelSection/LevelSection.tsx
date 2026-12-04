import type { ExerciseSummary, Level } from '@ts-dojo/shared'
import { useI18n } from '../../i18n'
import { ExerciseCard } from '../ExerciseCard/ExerciseCard'
import styles from './LevelSection.module.css'

interface LevelSectionProps {
  level: Level
  exercises: ExerciseSummary[]
  solvedIds: ReadonlySet<string>
  onDelete: (exercise: ExerciseSummary) => void
}

export function LevelSection({ level, exercises, solvedIds, onDelete }: LevelSectionProps) {
  const { t } = useI18n()

  return (
    <section className={styles.section}>
      <h2 className={styles.heading}>
        <span className={`${styles.dot} ${styles[level]}`} aria-hidden="true" />
        {t.levels[level]}
        <span className={styles.count}>{exercises.length}</span>
      </h2>

      <div className={styles.grid}>
        {exercises.map((exercise) => (
          <ExerciseCard
            key={exercise.id}
            exercise={exercise}
            solved={solvedIds.has(exercise.id)}
            onDelete={onDelete}
          />
        ))}
      </div>
    </section>
  )
}
