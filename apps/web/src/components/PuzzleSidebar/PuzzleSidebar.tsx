import { Link } from '@tanstack/react-router'
import type { PuzzleSummary } from '@ts-dojo/shared'
import { useI18n } from '../../i18n'
import styles from './PuzzleSidebar.module.css'

const LEVEL_ORDER = ['beginner', 'intermediate', 'advanced'] as const

interface PuzzleSidebarProps {
  puzzles: PuzzleSummary[]
  activeId: string
  solvedIds: ReadonlySet<string>
  collapsed: boolean
  onToggle: () => void
}

export function PuzzleSidebar({
  puzzles,
  activeId,
  solvedIds,
  collapsed,
  onToggle,
}: PuzzleSidebarProps) {
  const { t } = useI18n()
  const positions = new Map(puzzles.map((puzzle, index) => [puzzle.id, index + 1]))

  const groups = LEVEL_ORDER.map((level) => ({
    level,
    items: puzzles.filter((puzzle) => puzzle.level === level),
  })).filter((group) => group.items.length > 0)

  return (
    <aside className={`${styles.sidebar}${collapsed ? ` ${styles.compact}` : ''}`}>
      <div className={styles.top}>
        <Link to="/puzzles" className={styles.back} title={t.puzzles.back}>
          <span aria-hidden="true">←</span>
          <span className={styles.backLabel}> {t.puzzles.back}</span>
        </Link>
        <button
          type="button"
          className={styles.toggle}
          onClick={onToggle}
          aria-expanded={!collapsed}
          aria-label={collapsed ? t.puzzles.expandList : t.puzzles.collapseList}
          title={collapsed ? t.puzzles.expandList : t.puzzles.collapseList}
        >
          <span aria-hidden="true">{collapsed ? '»' : '«'}</span>
        </button>
      </div>

      <nav className={styles.nav} aria-label={t.nav.puzzles}>
        {groups.map((group) => (
          <div key={group.level} className={styles.group}>
            <p className={styles.groupTitle}>{t.levels[group.level]}</p>
            <ul>
              {group.items.map((puzzle) => {
                const isActive = puzzle.id === activeId
                const isSolved = solvedIds.has(puzzle.id)
                const position = positions.get(puzzle.id) ?? 0
                return (
                  <li key={puzzle.id}>
                    <Link
                      to="/puzzles/$puzzleId"
                      params={{ puzzleId: puzzle.id }}
                      className={`${styles.link}${isActive ? ` ${styles.isActive}` : ''}`}
                      aria-current={isActive ? 'page' : undefined}
                      title={collapsed ? puzzle.title : undefined}
                    >
                      <span className={styles.linkState} aria-hidden="true">
                        {isSolved ? '✓' : collapsed ? position : '•'}
                      </span>
                      <span className={styles.linkTitle}>{puzzle.title}</span>
                      {puzzle.origin === 'custom' && (
                        <span className={styles.linkOrigin} title={t.puzzles.custom}>
                          {t.puzzles.custom}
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
