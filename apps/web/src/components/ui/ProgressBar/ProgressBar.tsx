import { useI18n } from '../../../i18n'
import styles from './ProgressBar.module.css'

export function ProgressBar({ solved, total }: { solved: number; total: number }) {
  const { t } = useI18n()
  const percent = total === 0 ? 0 : Math.round((solved / total) * 100)

  return (
    <div className={styles.progress} aria-label={t.home.progressLabel}>
      <div className={styles.bar}>
        <span style={{ width: `${percent}%` }} />
      </div>
      <span className={styles.label}>{t.home.progress(solved, total)}</span>
    </div>
  )
}
