import { Link } from '@tanstack/react-router'
import type { ExerciseSummary } from '@ts-dojo/shared'
import { useI18n } from '../i18n'

const LEVEL_ORDER = ['beginner', 'intermediate', 'advanced'] as const

interface ExerciseSidebarProps {
  exercises: ExerciseSummary[]
  activeId: string
  solvedIds: ReadonlySet<string>
  collapsed: boolean
  onToggle: () => void
}

export function ExerciseSidebar({
  exercises,
  activeId,
  solvedIds,
  collapsed,
  onToggle,
}: ExerciseSidebarProps) {
  const { t } = useI18n()

  const groups = LEVEL_ORDER.map((level) => ({
    level,
    items: exercises.filter((exercise) => exercise.level === level),
  })).filter((group) => group.items.length > 0)

  return (
    <aside className={`exercise-sidebar${collapsed ? ' exercise-sidebar--compact' : ''}`}>
      <div className="sidebar-top">
        <Link to="/exercises" className="sidebar-back" title={t.exercise.back}>
          <span aria-hidden="true">←</span>
          <span className="sidebar-back__label"> {t.exercise.back}</span>
        </Link>
        <button
          type="button"
          className="sidebar-toggle"
          onClick={onToggle}
          aria-expanded={!collapsed}
          aria-label={collapsed ? 'Expandir lista' : 'Compactar lista'}
          title={collapsed ? 'Expandir lista' : 'Compactar lista'}
        >
          <span aria-hidden="true">{collapsed ? '»' : '«'}</span>
        </button>
      </div>

      <nav className="sidebar-nav" aria-label={t.nav.exercises}>
        {groups.map((group) => (
          <div key={group.level} className="sidebar-group">
            <p className="sidebar-group__title">{t.levels[group.level]}</p>
            <ul>
              {group.items.map((exercise) => {
                const isActive = exercise.id === activeId
                const isSolved = solvedIds.has(exercise.id)
                const position = exercises.indexOf(exercise) + 1
                return (
                  <li key={exercise.id}>
                    <Link
                      to="/exercises/$exerciseId"
                      params={{ exerciseId: exercise.id }}
                      className={`sidebar-link${isActive ? ' is-active' : ''}`}
                      aria-current={isActive ? 'page' : undefined}
                      title={collapsed ? exercise.title : undefined}
                    >
                      <span className="sidebar-link__state" aria-hidden="true">
                        {isSolved ? '✓' : collapsed ? position : '•'}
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