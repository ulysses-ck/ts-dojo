import type { Level } from '@ts-dojo/shared'
import { useI18n } from '../../../i18n'
import styles from './LevelBadge.module.css'

export function LevelBadge({ level }: { level: Level }) {
  const { t } = useI18n()
  return <span className={`${styles.badge} ${styles[level]}`}>{t.levels[level]}</span>
}
