import { Link } from '@tanstack/react-router'
import type { ExerciseSummary } from '@ts-dojo/shared'
import { useI18n } from '../../i18n'
import styles from './ExerciseSidebar.module.css'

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
  const positions = new Map(exercises.map((exercise, index) => [exercise.id, index + 1]))

  const groups = LEVEL_ORDER.map((level) => ({
    level,
    items: exercises.filter((exercise) => exercise.level === level),
  })).filter((group) => group.items.length > 0)

  return (
    <aside className={`${styles.sidebar}${collapsed ? ` ${styles.compact}` : ''}`}>
      <div className={styles.top}>
        <Link to="/exercises" className={styles.back} title={t.exercise.back}>
          <span aria-hidden="true">←</span>
          <span className={styles.backLabel}> {t.exercise.back}</span>
        </Link>
        <button
          type="button"
          className={styles.toggle}
          onClick={onToggle}
          aria-expanded={!collapsed}
          aria-label={collapsed ? t.exercise.expandList : t.exercise.collapseList}
          title={collapsed ? t.exercise.expandList : t.exercise.collapseList}
        >
          <span aria-hidden="true">{collapsed ? '»' : '«'}</span>
        </button>
      </div>

      <nav className={styles.nav} aria-label={t.nav.exercises}>
        {groups.map((group) => (
          <div key={group.level} className={styles.group}>
            <p className={styles.groupTitle}>{t.levels[group.level]}</p>
            <ul>
              {group.items.map((exercise) => {
                const isActive = exercise.id === activeId
                const isSolved = solvedIds.has(exercise.id)
                const position = positions.get(exercise.id) ?? 0
                return (
                  <li key={exercise.id}>
                    <Link
                      to="/exercises/$exerciseId"
                      params={{ exerciseId: exercise.id }}
                      className={`${styles.link}${isActive ? ` ${styles.isActive}` : ''}`}
                      aria-current={isActive ? 'page' : undefined}
                      title={collapsed ? exercise.title : undefined}
                    >
                      <span className={styles.linkState} aria-hidden="true">
                        {isSolved ? '✓' : collapsed ? position : '•'}
                      </span>
                      <span className={styles.linkTitle}>{exercise.title}</span>
                      {exercise.origin === 'custom' && (
                        <span className={styles.linkOrigin} title={t.home.custom}>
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
