import { useI18n } from '../i18n'
import type { CaseResult, RunResult } from '@ts-dojo/shared'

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
    <section className="results" aria-live="polite">
      <header className="results__header">
        <h2>{t.results.title}</h2>
        {result?.kind === 'ok' && (
          <span className={`results__score${passed === totalTests ? ' is-perfect' : ''}`}>
            {t.results.passed(passed, totalTests)}
          </span>
        )}
        {result && <span className="results__time">{t.results.duration(result.durationMs)}</span>}
      </header>

      <div className="results__body">
        {isRunning ? (
          <p className="results__placeholder">
            <span className="spinner" aria-hidden="true" /> {t.results.running}
          </p>
        ) : !result ? (
          <p className="results__placeholder">{t.results.idle}</p>
        ) : (
          <ResultContent result={result} challenge={challenge} />
        )}

        {!isRunning && result && (
          <div className="console">
            <h3>{t.results.console}</h3>
            {result.logs.length > 0 ? (
              <pre>{result.logs.join('\n')}</pre>
            ) : (
              <p className="console__empty">{t.results.emptyConsole}</p>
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
      <div className="result-error">
        <p className="result-error__title">{titles[result.kind]}</p>
        {result.error && <pre>{result.error}</pre>}
      </div>
    )
  }

  const passed = result.cases.filter((test) => test.status === 'pass').length
  const allPassed = passed === result.cases.length

  return (
    <>
      <p className={`result-summary${allPassed ? ' is-perfect' : ''}`}>
        {allPassed ? t.results.allPassed : t.results.someFailed}
      </p>

      {challenge && !result.revealed && (
        <p className="result-hint">{t.results.challengeHidden}</p>
      )}
      {result.revealed && <p className="result-hint">{t.results.challengeRevealed}</p>}

      <ul className="case-list">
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
    <li className={`case case--${test.status}`}>
      <span className="case__icon" aria-hidden="true">
        {test.status === 'pass' ? '✓' : test.status === 'fail' ? '✕' : '!'}
      </span>

      <div className="case__content">
        <div className="case__top">
          <span className="case__name">{test.name ?? t.results.testNumber(index + 1)}</span>
          <span className="case__time">{t.results.duration(test.durationMs)}</span>
        </div>
        <span className="sr-only">{label}</span>

        {test.message && <p className="case__message">{test.message}</p>}

        {test.expected !== undefined && (
          <div className="case__value">
            <span>{t.results.expected}</span>
            <code>{test.expected}</code>
          </div>
        )}
        {test.received !== undefined && (
          <div className="case__value case__value--received">
            <span>{t.results.received}</span>
            <code>{test.received}</code>
          </div>
        )}
      </div>
    </li>
  )
}
