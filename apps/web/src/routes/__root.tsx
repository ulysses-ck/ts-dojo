import { createRootRoute, Outlet, useRouter } from '@tanstack/react-router'
import { AppHeader } from '../components/AppHeader/AppHeader'
import { NotFound } from '../components/NotFound'
import { Button } from '../components/ui/Button/Button'
import { StatePage } from '../components/ui/StatePage/StatePage'
import { useI18n } from '../i18n'
import styles from './__root.module.css'

export const Route = createRootRoute({
  component: RootLayout,
  errorComponent: RootError,
  notFoundComponent: NotFound,
})

function RootLayout() {
  return (
    <div className={styles.shell}>
      <AppHeader />
      <Outlet />
    </div>
  )
}

function RootError() {
  const { t } = useI18n()
  const router = useRouter()

  return (
    <StatePage eyebrow={t.errors.eyebrow} title={t.errors.title} description={t.errors.description}>
      <Button variant="primary" onClick={() => void router.invalidate()}>
        {t.errors.retry}
      </Button>
    </StatePage>
  )
}
