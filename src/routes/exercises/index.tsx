import { createFileRoute, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { ExerciseCard } from '../../components/ExerciseCard'
import { ImportExerciseDialog } from '../../components/ImportExerciseDialog'
import { deleteCustomExercise, listExercises } from '../../db/exercise-repository'
import type { StoredExercise } from '../../db/database'
import { useI18n } from '../../i18n'
import { clearProgress, countSolved, useProgress } from '../../lib/progress'

export const Route = createFileRoute('/exercises/')({
  loader: () => listExercises(),
  component: ExercisesPage,
})

const LEVEL_ORDER = ['beginner', 'intermediate', 'advanced'] as const

function ExercisesPage() {
  const exercises = Route.useLoaderData()
  const progress = useProgress()
  const router = useRouter()
  const { t } = useI18n()
  const [isImportOpen, setIsImportOpen] = useState(false)

  const solvedIds = new Set(
    exercises.filter((exercise) => progress[exercise.id]?.solved).map((exercise) => exercise.id),
  )
  const solved = countSolved(
    progress,
    exercises.map((exercise) => exercise.id),
  )
  const percent = exercises.length === 0 ? 0 : Math.round((solved / exercises.length) * 100)

  const groups = LEVEL_ORDER.map((level) => ({
    level,
    items: exercises.filter((exercise) => exercise.level === level),
  })).filter((group) => group.items.length > 0)

  async function handleDelete(exercise: StoredExercise) {
    if (!window.confirm(t.home.deleteConfirm(exercise.title))) return
    await deleteCustomExercise(exercise.id)
    clearProgress(exercise.id)
    await router.invalidate()
  }

  return (
    <main className="page">
      <section className="hero">
        <p className="eyebrow">{t.home.eyebrow}</p>
        <h1 className="hero__title">{t.home.title}</h1>
        <p className="hero__subtitle">{t.home.subtitle}</p>

        <div className="hero__actions">
          <div className="progress" aria-label={t.home.progressLabel}>
            <div className="progress__bar">
              <span style={{ width: `${percent}%` }} />
            </div>
            <span className="progress__label">
              {t.home.progress(solved, exercises.length)}
            </span>
          </div>

          <button
            type="button"
            className="button button--primary"
            onClick={() => setIsImportOpen(true)}
          >
            {t.home.importExercise}
          </button>
        </div>
      </section>

      {exercises.length === 0 ? (
        <p className="empty-state">{t.home.empty}</p>
      ) : (
        <div className="catalog">
          {groups.map((group) => (
            <section key={group.level} className="level-section">
              <h2 className="level-heading">
                <span className={`level-dot level-dot--${group.level}`} aria-hidden="true" />
                {t.levels[group.level]}
                <span className="level-count">{group.items.length}</span>
              </h2>

              <div className="exercise-grid">
                {group.items.map((exercise) => (
                  <ExerciseCard
                    key={exercise.id}
                    exercise={exercise}
                    solved={solvedIds.has(exercise.id)}
                    onDelete={(item) => void handleDelete(item)}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      <footer className="page-footer">{t.footer}</footer>

      {isImportOpen && <ImportExerciseDialog onClose={() => setIsImportOpen(false)} />}
    </main>
  )
}
