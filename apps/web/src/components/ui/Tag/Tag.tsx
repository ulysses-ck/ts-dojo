import type { ReactNode } from 'react'
import styles from './Tag.module.css'

export function Tag({
  tone = 'neutral',
  children,
}: {
  tone?: 'neutral' | 'local'
  children: ReactNode
}) {
  return (
    <span className={`${styles.tag}${tone === 'local' ? ` ${styles.local}` : ''}`}>
      {children}
    </span>
  )
}
