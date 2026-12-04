import styles from './SolvedBadge.module.css'

export function SolvedBadge({ label, compact = false }: { label: string; compact?: boolean }) {
  return (
    <span className={`${styles.badge}${compact ? ` ${styles.compact}` : ''}`}>
      <span aria-hidden="true">✓</span> {label}
    </span>
  )
}
