import { useMemo } from 'react'
import type { ExerciseDetail } from '@ts-dojo/shared'
import { useI18n } from '../../i18n'
import { renderMarkdown } from '../../lib/markdown'
import { ExampleList } from '../ExampleList/ExampleList'
import { Button } from '../ui/Button/Button'
import { LevelBadge } from '../ui/LevelBadge/LevelBadge'
import { Tag } from '../ui/Tag/Tag'
import styles from './StatementPanel.module.css'

interface StatementPanelProps {
  exercise: ExerciseDetail
  isOpen: boolean
  onToggle: () => void
}

export function StatementPanel({ exercise, isOpen, onToggle }: StatementPanelProps) {
  const { t } = useI18n()
  const html = useMemo(() => renderMarkdown(exercise.statement), [exercise.statement])

  return (
    <section className={`${styles.statement}${isOpen ? ` ${styles.isOpen}` : ''}`}>
      {isOpen ? (
        <header className={styles.header}>
          <div className={styles.heading}>
            <div className={styles.badges}>
              <LevelBadge level={exercise.level} />
              {exercise.origin === 'custom' && (
                <Tag tone="local">{t.home.custom}</Tag>
              )}
              <Tag>{t.home.testCount(exercise.testCount)}</Tag>
            </div>
            <h1 className={styles.title}>{exercise.title}</h1>
            <p className={styles.summary}>{exercise.summary}</p>
          </div>

          <Button variant="ghost" onClick={onToggle}>
            {t.exercise.hideStatement}
          </Button>
        </header>
      ) : (
        <header className={styles.compactHeader}>
          <div className={styles.compactLeft}>
            <LevelBadge level={exercise.level} />
            <h1 className={styles.compactTitle} title={exercise.title}>
              {exercise.title}
            </h1>
          </div>

          <Button variant="ghost" onClick={onToggle}>
            {t.exercise.showStatement}
          </Button>
        </header>
      )}

      {isOpen && (
        <div className={styles.body}>
          <div className={styles.prose} dangerouslySetInnerHTML={{ __html: html }} />

          {exercise.examples.length > 0 && <ExampleList examples={exercise.examples} />}

          {exercise.hints.length > 0 && (
            <details className={styles.hints}>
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
