import type { ReactNode } from 'react'
import { Eyebrow } from '../Eyebrow/Eyebrow'
import { Page } from '../Page/Page'
import styles from './StatePage.module.css'

interface StatePageProps {
  eyebrow: string
  title: string
  description: string
  children?: ReactNode
}

export function StatePage({ eyebrow, title, description, children }: StatePageProps) {
  return (
    <Page className={styles.statePage}>
      <Eyebrow>{eyebrow}</Eyebrow>
      <h1>{title}</h1>
      <p>{description}</p>
      {children}
    </Page>
  )
}
