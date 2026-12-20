import { useId } from 'react'
import type { ExerciseExample } from '@ts-dojo/shared'
import { useI18n } from '../../i18n'
import styles from './ExampleList.module.css'

interface ExampleListProps {
  examples: ExerciseExample[]
}

export function ExampleList({ examples }: ExampleListProps) {
  const { t } = useI18n()
  const headingId = useId()

  return (
    <section className={styles.examples} aria-labelledby={headingId}>
      <h2 id={headingId} className={styles.heading}>
        {t.exercise.examples}
      </h2>

      <ul className={styles.list}>
        {examples.map((example, index) => (
          <li key={`${index}-${example.input}`} className={styles.example}>
            <div className={styles.cell}>
              <span className={styles.label}>{t.exercise.input}</span>
              <pre className={styles.value}>
                <code>{example.input}</code>
              </pre>
            </div>

            <span className={styles.arrow} aria-hidden="true">
              →
            </span>

            <div className={`${styles.cell} ${styles.output}`}>
              <span className={styles.label}>{t.exercise.output}</span>
              <pre className={styles.value}>
                <code>{example.output}</code>
              </pre>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
