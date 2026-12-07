import type { ExerciseSubmissionsState } from '../../hooks/use-exercise-submissions'
import { useI18n } from '../../i18n'
import { Button } from '../ui/Button/Button'
import { Spinner } from '../ui/Spinner/Spinner'
import styles from './SubmissionHistory.module.css'

const timestampFormat = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium',
  timeStyle: 'short',
})

function formatTimestamp(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : timestampFormat.format(date)
}

const STATUS_CLASS = {
  passed: styles.statusPassed,
  failed: styles.statusFailed,
  error: styles.statusError,
} as const

interface SubmissionHistoryProps {
  state: ExerciseSubmissionsState
}

export function SubmissionHistory({ state }: SubmissionHistoryProps) {
  const { t } = useI18n()
  const {
    items,
    total,
    isLoading,
    isLoadingMore,
    error,
    hasMore,
    selectedId,
    select,
    loadMore,
    refresh,
  } = state

  const errorBox = error && (
    <div className={styles.errorBox} role="alert">
      <p className={styles.errorTitle}>{t.history.error}</p>
      <p className={styles.errorDetail}>{error}</p>
      <Button variant="ghost" onClick={() => void refresh()}>
        {t.history.retry}
      </Button>
    </div>
  )

  return (
    <section className={styles.history} aria-label={t.history.title}>
      <header className={styles.header}>
        <h2 className={styles.title}>{t.history.title}</h2>
        {total > 0 && (
          <span className={styles.count}>{t.history.count(items.length, total)}</span>
        )}
      </header>

      <div className={styles.body}>
        {isLoading ? (
          <p className={styles.placeholder}>
            <Spinner /> {t.history.loading}
          </p>
        ) : items.length === 0 ? (
          errorBox || <p className={styles.placeholder}>{t.history.empty}</p>
        ) : (
          <>
            {errorBox}
            <ul className={styles.list}>
              {items.map((item) => {
                const selected = item.id === selectedId
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      className={`${styles.row}${selected ? ` ${styles.rowSelected}` : ''}`}
                      aria-current={selected ? 'true' : undefined}
                      onClick={() => select(item.id)}
                    >
                      <span className={styles.rowTop}>
                        <span
                          className={`${styles.status} ${STATUS_CLASS[item.status]}`}
                        >
                          {t.history.status[item.status]}
                        </span>
                        <time className={styles.timestamp} dateTime={item.createdAt}>
                          {formatTimestamp(item.createdAt)}
                        </time>
                      </span>

                      <span className={styles.meta}>
                        <span>{t.results.passed(item.passedCount, item.testCount)}</span>
                        <span>{t.results.duration(item.durationMs)}</span>
                        {item.kind !== 'ok' && (
                          <span className={styles.kind}>{t.history.kind[item.kind]}</span>
                        )}
                      </span>

                      {item.metrics && (
                        <span className={styles.metrics}>
                          <span>
                            {t.history.metrics.cognitive}{' '}
                            {item.metrics.cognitiveComplexity}
                          </span>
                          <span>
                            {t.history.metrics.time} ~{item.metrics.estimatedTime}
                          </span>
                        </span>
                      )}
                    </button>
                  </li>
                )
              })}
            </ul>

            {hasMore && (
              <div className={styles.more}>
                <Button
                  variant="ghost"
                  onClick={() => void loadMore()}
                  disabled={isLoadingMore}
                >
                  {isLoadingMore ? t.history.loadingMore : t.history.loadMore}
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  )
}
