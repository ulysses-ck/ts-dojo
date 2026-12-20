import { useEffect, useState } from 'react'
import type { CaseResult, Submission } from '@ts-dojo/shared'
import type { ExerciseSubmissionsState } from '../../hooks/use-exercise-submissions'
import { useI18n } from '../../i18n'
import { diffLines } from '../../lib/diff'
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

const CASE_STATUS_CLASS = {
  pass: styles.casePass,
  fail: styles.caseFail,
  error: styles.caseError,
} as const

const DIFF_CLASS = {
  same: styles.diffSame,
  added: styles.diffAdded,
  removed: styles.diffRemoved,
} as const

interface SubmissionHistoryProps {
  state: ExerciseSubmissionsState
  onRestore: (code: string) => void
  scope?: 'exercise' | 'puzzle'
}

export function SubmissionHistory({
  state,
  onRestore,
  scope = 'exercise',
}: SubmissionHistoryProps) {
  const { t } = useI18n()
  const historyCopy = scope === 'puzzle' ? t.puzzles.history : t.history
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
    clear,
  } = state

  function handleClear() {
    if (!window.confirm(historyCopy.clearConfirm)) return
    void clear()
  }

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
        {items.length > 0 && (
          <Button variant="ghost" onClick={handleClear} disabled={isLoading}>
            {t.history.clear}
          </Button>
        )}
      </header>

      <div className={`${styles.content}${selectedId ? ` ${styles.split}` : ''}`}>
        <div className={styles.listPane}>
          {isLoading ? (
            <p className={styles.placeholder}>
              <Spinner /> {t.history.loading}
            </p>
          ) : items.length === 0 ? (
            errorBox || <p className={styles.placeholder}>{historyCopy.empty}</p>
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
                          <span>
                            {scope === 'puzzle'
                              ? t.puzzles.results.passed(item.passedCount, item.testCount)
                              : t.results.passed(item.passedCount, item.testCount)}
                          </span>
                          <span>{t.results.duration(item.durationMs)}</span>
                          {item.kind !== 'ok' && (
                            <span className={styles.kind}>
                              {t.history.kind[item.kind]}
                            </span>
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

        {selectedId && (
          <div className={styles.detailPane}>
            <SubmissionDetail state={state} onRestore={onRestore} scope={scope} />
          </div>
        )}
      </div>
    </section>
  )
}

function SubmissionDetail({
  state,
  onRestore,
  scope,
}: {
  state: ExerciseSubmissionsState
  onRestore: (code: string) => void
  scope: 'exercise' | 'puzzle'
}) {
  const { t } = useI18n()
  const { detail, isDetailLoading, detailError, detailNotFound, items, getDetail } = state

  if (isDetailLoading) {
    return (
      <p className={styles.placeholder}>
        <Spinner /> {t.history.detail.loading}
      </p>
    )
  }

  if (detailNotFound) {
    return <p className={styles.placeholder}>{t.history.detail.notFound}</p>
  }

  if (detailError) {
    return (
      <div className={styles.errorBox} role="alert">
        <p className={styles.errorTitle}>{t.history.detail.error}</p>
        <p className={styles.errorDetail}>{detailError}</p>
      </div>
    )
  }

  if (!detail) return null

  const selectedIndex = items.findIndex((item) => item.id === detail.id)
  const older = selectedIndex >= 0 ? items.slice(selectedIndex + 1) : []

  return (
    <DetailBody
      key={detail.id}
      detail={detail}
      older={older}
      getDetail={getDetail}
      onRestore={onRestore}
      scope={scope}
    />
  )
}

function DetailBody({
  detail,
  older,
  getDetail,
  onRestore,
  scope,
}: {
  detail: Submission
  older: ExerciseSubmissionsState['items']
  getDetail: ExerciseSubmissionsState['getDetail']
  onRestore: (code: string) => void
  scope: 'exercise' | 'puzzle'
}) {
  const { t } = useI18n()
  const [baselineId, setBaselineId] = useState<string | null>(older[0]?.id ?? null)
  const [baseline, setBaseline] = useState<Submission | null>(null)
  const [isBaselineLoading, setIsBaselineLoading] = useState(false)

  useEffect(() => {
    let cancelled = false
    if (!baselineId) {
      setBaseline(null)
      setIsBaselineLoading(false)
      return
    }

    setBaseline(null)
    setIsBaselineLoading(true)
    void getDetail(baselineId).then((submission) => {
      if (cancelled) return
      setBaseline(submission)
      setIsBaselineLoading(false)
    })

    return () => {
      cancelled = true
    }
  }, [baselineId, getDetail])

  const kindTitles = {
    'compile-error': t.results.compileError,
    timeout: t.results.timeout,
    'worker-error': t.results.sandboxError,
    ok: '',
  } as const

  const diff = baseline ? diffLines(baseline.code, detail.code) : null
  const challengeHidden =
    scope === 'exercise' && detail.challenge && detail.status !== 'passed'

  function handleRestore() {
    if (!window.confirm(t.history.detail.restoreConfirm)) return
    onRestore(detail.code)
  }

  return (
    <div className={styles.detail}>
      <div className={styles.detailHead}>
        <span className={`${styles.status} ${STATUS_CLASS[detail.status]}`}>
          {t.history.status[detail.status]}
        </span>
        <time className={styles.timestamp} dateTime={detail.createdAt}>
          {formatTimestamp(detail.createdAt)}
        </time>
      </div>

      <dl className={styles.facts}>
        <div>
          <dt>{t.history.detail.language}</dt>
          <dd>{detail.language}</dd>
        </div>
        <div>
          <dt>{t.history.detail.measured}</dt>
          <dd>{t.results.duration(detail.durationMs)}</dd>
        </div>
      </dl>

      <section className={styles.section}>
        <h3 className={styles.sectionTitle}>{t.history.detail.metrics}</h3>
        {scope === 'puzzle' ? (
          <p className={styles.note}>{t.puzzles.history.noMetrics}</p>
        ) : detail.metrics ? (
          <>
            <span className={styles.estimateBadge}>{t.history.detail.estimated}</span>
            <dl className={styles.facts}>
              <div>
                <dt>{t.history.detail.complexity}</dt>
                <dd>
                  {detail.metrics.cognitiveComplexity} ·{' '}
                  {t.history.detail.level[detail.metrics.cognitiveLevel]}
                </dd>
              </div>
              <div>
                <dt>{t.history.detail.time}</dt>
                <dd>~{detail.metrics.estimatedTime}</dd>
              </div>
              <div>
                <dt>{t.history.detail.space}</dt>
                <dd>~{detail.metrics.estimatedSpace}</dd>
              </div>
            </dl>
          </>
        ) : (
          <p className={styles.note}>{t.history.detail.noMetrics}</p>
        )}
      </section>

      <section className={styles.section}>
        <h3 className={styles.sectionTitle}>{t.history.detail.cases}</h3>
        {detail.kind !== 'ok' ? (
          <div className={styles.errorBox}>
            <p className={styles.errorTitle}>{kindTitles[detail.kind]}</p>
            {detail.error && <pre className={styles.errorPre}>{detail.error}</pre>}
          </div>
        ) : challengeHidden ? (
          <p className={styles.note}>{t.history.detail.challengeHidden}</p>
        ) : (
          <ul className={styles.caseList}>
            {detail.cases.map((test, index) => (
              <DetailCase
                key={`${index}-${test.name ?? 'hidden'}`}
                test={test}
                index={index}
                showDuration={scope === 'exercise'}
              />
            ))}
          </ul>
        )}
      </section>

      <section className={styles.section}>
        <h3 className={styles.sectionTitle}>{t.history.detail.code}</h3>
        <pre className={styles.code}>{detail.code}</pre>
        {scope === 'puzzle' && (
          <p className={styles.note}>{t.puzzles.history.tracesNotStored}</p>
        )}
      </section>

      <section className={styles.section}>
        <h3 className={styles.sectionTitle}>{t.history.detail.diff}</h3>
        {older.length > 0 ? (
          <label className={styles.baseline}>
            <span>{t.history.detail.baseline}</span>
            <select
              value={baselineId ?? ''}
              onChange={(event) => setBaselineId(event.target.value || null)}
            >
              {older.map((item) => (
                <option key={item.id} value={item.id}>
                  {formatTimestamp(item.createdAt)} · {t.history.status[item.status]} ·{' '}
                  {t.results.duration(item.durationMs)}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p className={styles.note}>{t.history.detail.noBaseline}</p>
        )}

        {baselineId && isBaselineLoading ? (
          <p className={styles.note}>
            <Spinner /> {t.history.detail.loading}
          </p>
        ) : diff ? (
          diff.length === 0 ? (
            <p className={styles.note}>{t.history.detail.diffEmpty}</p>
          ) : (
            <pre className={styles.diff}>
              {diff.map((line, index) => (
                <span
                  key={`${index}-${line.type}`}
                  className={`${styles.diffLine} ${DIFF_CLASS[line.type]}`}
                >
                  <span className={styles.diffMark} aria-hidden="true">
                    {line.type === 'added' ? '+' : line.type === 'removed' ? '-' : ' '}
                  </span>
                  <span className={styles.diffText}>{line.text}</span>
                </span>
              ))}
            </pre>
          )
        ) : baselineId ? (
          <p className={styles.note}>{t.history.detail.baselineUnavailable}</p>
        ) : null}
      </section>

      <div className={styles.detailActions}>
        <Button variant="primary" onClick={handleRestore}>
          {t.history.detail.restore}
        </Button>
      </div>
    </div>
  )
}

function DetailCase({
  test,
  index,
  showDuration,
}: {
  test: CaseResult
  index: number
  showDuration: boolean
}) {
  const { t } = useI18n()

  return (
    <li className={`${styles.case} ${CASE_STATUS_CLASS[test.status]}`}>
      <span className={styles.caseStatus}>{t.results[test.status]}</span>
      <span className={styles.caseName}>{test.name ?? t.results.testNumber(index + 1)}</span>
      {showDuration && (
        <span className={styles.caseTime}>{t.results.duration(test.durationMs)}</span>
      )}

      {test.message && <p className={styles.caseMessage}>{test.message}</p>}

      {test.expected !== undefined && (
        <div className={styles.caseValue}>
          <span>{t.results.expected}</span>
          <code>{test.expected}</code>
        </div>
      )}
      {test.received !== undefined && (
        <div className={styles.caseValue}>
          <span>{t.results.received}</span>
          <code>{test.received}</code>
        </div>
      )}
    </li>
  )
}
