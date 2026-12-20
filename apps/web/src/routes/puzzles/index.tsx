import { createFileRoute, useRouter } from '@tanstack/react-router'
import type { PuzzleSummary } from '@ts-dojo/shared'
import { PuzzleCard } from '../../components/PuzzleCard/PuzzleCard'
import { buttonClassName } from '../../components/ui/Button/Button'
import { Eyebrow } from '../../components/ui/Eyebrow/Eyebrow'
import { Page } from '../../components/ui/Page/Page'
import { useI18n } from '../../i18n'
import { deletePuzzle, listPuzzles, puzzleGuideUrl } from '../../lib/api'
import {
  clearPuzzleProgress,
  countPuzzlesSolved,
  usePuzzleProgress,
} from '../../lib/puzzle-progress'
import styles from './index.module.css'

export const Route = createFileRoute('/puzzles/')({
  loader: () => listPuzzles(),
  component: PuzzlesPage,
})

const LEVEL_ORDER = ['beginner', 'intermediate', 'advanced'] as const

function PuzzlesPage() {
  const puzzles = Route.useLoaderData()
  const progress = usePuzzleProgress()
  const router = useRouter()
  const { t } = useI18n()

  const solvedIds = new Set(
    puzzles.filter((puzzle) => progress[puzzle.id]?.solved).map((puzzle) => puzzle.id),
  )
  const solved = countPuzzlesSolved(
    progress,
    puzzles.map((puzzle) => puzzle.id),
  )
  const percent = puzzles.length === 0 ? 0 : Math.round((solved / puzzles.length) * 100)

  const groups = LEVEL_ORDER.map((level) => ({
    level,
    items: puzzles.filter((puzzle) => puzzle.level === level),
  })).filter((group) => group.items.length > 0)

  async function handleDelete(puzzle: PuzzleSummary) {
    if (!window.confirm(t.puzzles.deleteConfirm(puzzle.title))) return
    await deletePuzzle(puzzle.id)
    clearPuzzleProgress(puzzle.id)
    await router.invalidate()
  }

  return (
    <Page>
      <section className={styles.hero}>
        <Eyebrow>{t.puzzles.eyebrow}</Eyebrow>
        <h1 className={styles.title}>{t.puzzles.title}</h1>
        <p className={styles.subtitle}>{t.puzzles.subtitle}</p>

        <div className={styles.actions}>
          <div
            className={styles.progress}
            aria-label={t.puzzles.progress(solved, puzzles.length)}
          >
            <div className={styles.bar}>
              <span style={{ width: `${percent}%` }} />
            </div>
            <span className={styles.progressLabel}>
              {t.puzzles.progress(solved, puzzles.length)}
            </span>
          </div>
          <a className={buttonClassName('ghost')} href={puzzleGuideUrl}>
            {t.puzzles.guide}
          </a>
        </div>
      </section>

      {puzzles.length === 0 ? (
        <p className={styles.emptyState}>{t.puzzles.empty}</p>
      ) : (
        <div className={styles.catalog}>
          {groups.map((group) => (
            <section key={group.level} className={styles.section}>
              <h2 className={styles.heading}>
                <span className={`${styles.dot} ${styles[group.level]}`} aria-hidden="true" />
                {t.levels[group.level]}
                <span className={styles.count}>{group.items.length}</span>
              </h2>

              <div className={styles.grid}>
                {group.items.map((puzzle) => (
                  <PuzzleCard
                    key={puzzle.id}
                    puzzle={puzzle}
                    solved={solvedIds.has(puzzle.id)}
                    onDelete={(item) => void handleDelete(item)}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      <footer className={styles.footer}>{t.footer}</footer>
    </Page>
  )
}
