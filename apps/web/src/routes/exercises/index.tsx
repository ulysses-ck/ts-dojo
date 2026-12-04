import { createFileRoute, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import type { ExerciseSummary } from '@ts-dojo/shared'
import { CatalogHero } from '../../components/CatalogHero/CatalogHero'
import { ImportExerciseDialog } from '../../components/ImportExerciseDialog/ImportExerciseDialog'
import { LevelSection } from '../../components/LevelSection/LevelSection'
import { Page } from '../../components/ui/Page/Page'
import { useI18n } from '../../i18n'
import { deleteExercise, listExercises } from '../../lib/api'
import { clearProgress, countSolved, useProgress } from '../../lib/progress'
import styles from './index.module.css'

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

  const groups = LEVEL_ORDER.map((level) => ({
    level,
    items: exercises.filter((exercise) => exercise.level === level),
  })).filter((group) => group.items.length > 0)

  async function handleDelete(exercise: ExerciseSummary) {
    if (!window.confirm(t.home.deleteConfirm(exercise.title))) return
    await deleteExercise(exercise.id)
    clearProgress(exercise.id)
    await router.invalidate()
  }

  return (
    <Page>
      <CatalogHero
        solved={solved}
        total={exercises.length}
        onImport={() => setIsImportOpen(true)}
      />

      {exercises.length === 0 ? (
        <p className={styles.emptyState}>{t.home.empty}</p>
      ) : (
        <div className={styles.catalog}>
          {groups.map((group) => (
            <LevelSection
              key={group.level}
              level={group.level}
              exercises={group.items}
              solvedIds={solvedIds}
              onDelete={(item) => void handleDelete(item)}
            />
          ))}
        </div>
      )}

      <footer className={styles.footer}>{t.footer}</footer>

      {isImportOpen && <ImportExerciseDialog onClose={() => setIsImportOpen(false)} />}
    </Page>
  )
}
