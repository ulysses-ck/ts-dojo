import { useMemo } from 'react'
import type { PuzzleDetail } from '@ts-dojo/shared'
import { useI18n } from '../../i18n'
import { renderMarkdown } from '../../lib/markdown'
import {
  PUZZLE_ACTION_SIGNATURES,
  PUZZLE_SENSOR_SIGNATURES,
} from '../../lib/puzzle-declarations'
import { Button } from '../ui/Button/Button'
import { LevelBadge } from '../ui/LevelBadge/LevelBadge'
import { Tag } from '../ui/Tag/Tag'
import styles from './PuzzleStatementPanel.module.css'

interface PuzzleStatementPanelProps {
  puzzle: PuzzleDetail
  isOpen: boolean
  onToggle: () => void
}

export function PuzzleStatementPanel({
  puzzle,
  isOpen,
  onToggle,
}: PuzzleStatementPanelProps) {
  const { t } = useI18n()
  const html = useMemo(() => renderMarkdown(puzzle.statement), [puzzle.statement])

  return (
    <section className={`${styles.statement}${isOpen ? ` ${styles.isOpen}` : ''}`}>
      {isOpen ? (
        <header className={styles.header}>
          <div className={styles.heading}>
            <div className={styles.badges}>
              <LevelBadge level={puzzle.level} />
              {puzzle.origin === 'custom' && <Tag tone="local">{t.puzzles.custom}</Tag>}
              <Tag>{t.puzzles.checkCount(puzzle.checkCount)}</Tag>
            </div>
            <h1 className={styles.title}>{puzzle.title}</h1>
            <p className={styles.summary}>{puzzle.summary}</p>
          </div>

          <Button variant="ghost" onClick={onToggle}>
            {t.puzzles.hideStatement}
          </Button>
        </header>
      ) : (
        <header className={styles.compactHeader}>
          <div className={styles.compactLeft}>
            <LevelBadge level={puzzle.level} />
            <h1 className={styles.compactTitle} title={puzzle.title}>
              {puzzle.title}
            </h1>
          </div>

          <Button variant="ghost" onClick={onToggle}>
            {t.puzzles.showStatement}
          </Button>
        </header>
      )}

      {isOpen && (
        <div className={styles.body}>
          <div className={styles.prose} dangerouslySetInnerHTML={{ __html: html }} />

          {puzzle.hints.length > 0 && (
            <details className={styles.hints}>
              <summary>{t.puzzles.hints}</summary>
              <ul>
                {puzzle.hints.map((hint) => (
                  <li key={hint}>{hint}</li>
                ))}
              </ul>
            </details>
          )}

          <section className={styles.commands}>
            <h2 className={styles.commandsTitle}>{t.puzzles.statement.commands}</h2>

            <h3 className={styles.commandsGroup}>{t.puzzles.statement.actions}</h3>
            <ul className={styles.commandList}>
              {puzzle.actions.map((action) => (
                <li key={action}>
                  <code>{PUZZLE_ACTION_SIGNATURES[action]}</code>
                  <span>{t.puzzles.commands[action]}</span>
                </li>
              ))}
            </ul>

            <h3 className={styles.commandsGroup}>{t.puzzles.statement.sensors}</h3>
            <ul className={styles.commandList}>
              {puzzle.sensors.map((sensor) => (
                <li key={sensor}>
                  <code>{PUZZLE_SENSOR_SIGNATURES[sensor]}</code>
                  <span>{t.puzzles.commands[sensor]}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </section>
  )
}
