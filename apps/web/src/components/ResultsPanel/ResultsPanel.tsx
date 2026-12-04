import type { CaseResult, RunResult } from '@ts-dojo/shared'
import { useI18n } from '../../i18n'
import { Spinner } from '../ui/Spinner/Spinner'
import styles from './ResultsPanel.module.css'

const STATUS_CLASS = {
  pass: styles.casePass,
  fail: styles.caseFail,
  error: styles.caseError,
} as const

interface ResultsPanelProps {
  result: RunResult | null
  isRunning: boolean
  totalTests: number
  challenge: boolean
}

export function ResultsPanel({ result, isRunning, totalTests, challenge }: ResultsPanelProps) {
  const { t } = useI18n()
  const passed = result?.cases.filter((test) => test.status === 'pass').length ?? 0

  return (
    <section className={styles.results} aria-live="polite">
      <header className={styles.header}>
        <h2 className={styles.title}>{t.results.title}</h2>
        {result?.kind === 'ok' && (
          <span
            className={`${styles.score}${passed === totalTests ? ` ${styles.scorePerfect}` : ''}`}
          >
            {t.results.passed(passed, totalTests)}
          </span>
        )}
        {result && <span className={styles.time}>{t.results.duration(result.durationMs)}</span>}
      </header>

      <div className={styles.body}>
        {isRunning ? (
          <p className={styles.placeholder}>
            <Spinner /> {t.results.running}
          </p>
        ) : !result ? (
          <p className={styles.placeholder}>{t.results.idle}</p>
        ) : (
          <ResultContent result={result} challenge={challenge} />
        )}

        {!isRunning && result && (
          <div className={styles.console}>
            <h3 className={styles.consoleTitle}>{t.results.console}</h3>
            {result.logs.length > 0 ? (
              <pre>{result.logs.join('\n')}</pre>
            ) : (
              <p className={styles.consoleEmpty}>{t.results.emptyConsole}</p>
            )}
          </div>
        )}
      </div>
    </section>
  )
}

function ResultContent({ result, challenge }: { result: RunResult; challenge: boolean }) {
  const { t } = useI18n()

  if (result.kind !== 'ok') {
    const titles = {
      'compile-error': t.results.compileError,
      timeout: t.results.timeout,
      'worker-error': t.results.sandboxError,
      ok: '',
    } as const

    return (
      <div className={styles.errorBox}>
        <p className={styles.errorTitle}>{titles[result.kind]}</p>
        {result.error && <pre>{result.error}</pre>}
      </div>
    )
  }

  const passed = result.cases.filter((test) => test.status === 'pass').length
  const allPassed = passed === result.cases.length

  return (
    <>
      <p className={`${styles.summary}${allPassed ? ` ${styles.summaryPerfect}` : ''}`}>
        {allPassed ? t.results.allPassed : t.results.someFailed}
      </p>

      {challenge && !result.revealed && (
        <p className={styles.hint}>{t.results.challengeHidden}</p>
      )}
      {result.revealed && <p className={styles.hint}>{t.results.challengeRevealed}</p>}

      <ul className={styles.caseList}>
        {result.cases.map((test, index) => (
          <CaseRow key={`${index}-${test.name ?? 'hidden'}`} test={test} index={index} />
        ))}
      </ul>
    </>
  )
}

function CaseRow({ test, index }: { test: CaseResult; index: number }) {
  const { t } = useI18n()
  const label = t.results[test.status]

  return (
    <li className={`${styles.case} ${STATUS_CLASS[test.status]}`}>
      <span className={styles.icon} aria-hidden="true">
        {test.status === 'pass' ? '✓' : test.status === 'fail' ? '✕' : '!'}
      </span>

      <div className={styles.content}>
        <div className={styles.top}>
          <span className={styles.name}>{test.name ?? t.results.testNumber(index + 1)}</span>
          <span className={styles.caseTime}>{t.results.duration(test.durationMs)}</span>
        </div>
        <span className="sr-only">{label}</span>

        {test.message && <p className={styles.message}>{test.message}</p>}

        {test.expected !== undefined && (
          <div className={styles.value}>
            <span className={styles.valueLabel}>{t.results.expected}</span>
            <code>{test.expected}</code>
          </div>
        )}
        {test.received !== undefined && (
          <div className={`${styles.value} ${styles.valueReceived}`}>
            <span className={styles.valueLabel}>{t.results.received}</span>
            <code>{test.received}</code>
          </div>
        )}
      </div>
    </li>
  )
}
