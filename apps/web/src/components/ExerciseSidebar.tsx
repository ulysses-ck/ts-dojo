import { Link } from '@tanstack/react-router'
import type { ExerciseSummary } from '@ts-dojo/shared'
import { useI18n } from '../i18n'

interface ExerciseSidebarProps {
  exercises: ExerciseSummary[]
  activeId: string
  solvedIds: ReadonlySet<string>
}

const LEVEL_ORDER = ['beginner', 'intermediate', 'advanced'] as const

export function ExerciseSidebar({ exercises, activeId, solvedIds }: ExerciseSidebarProps) {
  const { t } = useI18n()

  const groups = LEVEL_ORDER.map((level) => ({
    level,
    items: exercises.filter((exercise) => exercise.level === level),
  })).filter((group) => group.items.length > 0)

  return (
    <aside className="exercise-sidebar">
      <Link to="/exercises" className="sidebar-back">
        <span aria-hidden="true">←</span> {t.exercise.back}
      </Link>

      <nav className="sidebar-nav" aria-label={t.nav.exercises}>
        {groups.map((group) => (
          <div key={group.level} className="sidebar-group">
            <p className="sidebar-group__title">{t.levels[group.level]}</p>
            <ul>
              {group.items.map((exercise) => {
                const isActive = exercise.id === activeId
                const isSolved = solvedIds.has(exercise.id)
                return (
                  <li key={exercise.id}>
                    <Link
                      to="/exercises/$exerciseId"
                      params={{ exerciseId: exercise.id }}
                      className={`sidebar-link${isActive ? ' is-active' : ''}`}
                      aria-current={isActive ? 'page' : undefined}
                    >
                      <span className="sidebar-link__state" aria-hidden="true">
                        {isSolved ? '✓' : '•'}
                      </span>
                      <span className="sidebar-link__title">{exercise.title}</span>
                      {exercise.origin === 'custom' && (
                        <span className="sidebar-link__origin" title={t.home.custom}>
                          {t.home.custom}
                        </span>
                      )}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </nav>
    </aside>
  )
}
