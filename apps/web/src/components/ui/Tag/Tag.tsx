import type { ReactNode } from 'react'
import styles from './Tag.module.css'

export function Tag({
  tone = 'neutral',
  children,
}: {
  tone?: 'neutral' | 'local' | 'category'
  children: ReactNode
}) {
  const toneClass = tone === 'neutral' ? '' : ` ${styles[tone]}`
  return <span className={`${styles.tag}${toneClass}`}>{children}</span>
}
