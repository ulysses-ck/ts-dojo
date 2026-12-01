import { useMemo } from 'react'
import type { StoredExercise } from '../db/database'
import { useI18n } from '../i18n'
import { renderMarkdown } from '../lib/markdown'
import { LevelBadge } from './LevelBadge'

interface StatementPanelProps {
  exercise: StoredExercise
  isOpen: boolean
  onToggle: () => void
}

export function StatementPanel({ exercise, isOpen, onToggle }: StatementPanelProps) {
  const { t } = useI18n()
  const html = useMemo(() => renderMarkdown(exercise.statement), [exercise.statement])

  return (
    <section className={`statement${isOpen ? ' is-open' : ''}`}>
      <header className="statement__header">
        <div className="statement__heading">
          <div className="statement__badges">
            <LevelBadge level={exercise.level} />
            {exercise.origin === 'local' && <span className="tag tag--local">{t.home.imported}</span>}
            <span className="tag">{t.home.testCount(exercise.tests.length)}</span>
          </div>
          <h1 className="statement__title">{exercise.title}</h1>
          <p className="statement__summary">{exercise.summary}</p>
        </div>

        <button type="button" className="button button--ghost" onClick={onToggle}>
          {isOpen ? t.exercise.hideStatement : t.exercise.showStatement}
        </button>
      </header>

      {isOpen && (
        <div className="statement__body">
          <div className="prose" dangerouslySetInnerHTML={{ __html: html }} />

          {exercise.hints.length > 0 && (
            <details className="hints">
              <summary>{t.exercise.hints}</summary>
              <ul>
                {exercise.hints.map((hint) => (
                  <li key={hint}>{hint}</li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </section>
  )
}
