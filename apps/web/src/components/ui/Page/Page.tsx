import type { ReactNode } from 'react'
import styles from './Page.module.css'

export function Page({ className, children }: { className?: string; children: ReactNode }) {
  return <main className={[styles.page, className].filter(Boolean).join(' ')}>{children}</main>
}
