import type { Level } from '@ts-dojo/shared'
import { useI18n } from '../i18n'

export function LevelBadge({ level }: { level: Level }) {
  const { t } = useI18n()
  return <span className={`level-badge level-badge--${level}`}>{t.levels[level]}</span>
}
