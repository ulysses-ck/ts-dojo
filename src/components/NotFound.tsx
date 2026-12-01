import { Link } from '@tanstack/react-router'
import { useI18n } from '../i18n'

export function NotFound() {
  const { t } = useI18n()

  return (
    <main className="page state-page">
      <p className="eyebrow">404</p>
      <h1>{t.notFound.title}</h1>
      <p>{t.notFound.description}</p>
      <Link to="/exercises" className="button button--primary">
        {t.notFound.back}
      </Link>
    </main>
  )
}
