import { createRootRoute, Outlet, useRouter } from '@tanstack/react-router'
import { AppHeader } from '../components/AppHeader'
import { NotFound } from '../components/NotFound'
import { useI18n } from '../i18n'

export const Route = createRootRoute({
  component: RootLayout,
  errorComponent: RootError,
  notFoundComponent: NotFound,
})

function RootLayout() {
  return (
    <div className="app-shell">
      <AppHeader />
      <Outlet />
    </div>
  )
}

function RootError() {
  const { t } = useI18n()
  const router = useRouter()

  return (
    <main className="page state-page">
      <p className="eyebrow">{t.errors.eyebrow}</p>
      <h1>{t.errors.title}</h1>
      <p>{t.errors.description}</p>
      <button
        type="button"
        className="button button--primary"
        onClick={() => void router.invalidate()}
      >
        {t.errors.retry}
      </button>
    </main>
  )
}
