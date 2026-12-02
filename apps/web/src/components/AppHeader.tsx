import { Link } from '@tanstack/react-router'
import { useI18n } from '../i18n'

export function AppHeader() {
  const { t } = useI18n()

  return (
    <header className="app-header">
      <Link to="/exercises" className="brand">
        <span className="brand-mark" aria-hidden="true">
          {'{ }'}
        </span>
        <span className="brand-name">{t.brand}</span>
      </Link>

      <nav className="app-nav" aria-label={t.nav.main}>
        <Link to="/exercises" className="nav-link">
          {t.nav.exercises}
        </Link>
        <a
          className="nav-link nav-link--muted"
          href="https://github.com/ulysses-ck/ts-dojo"
          target="_blank"
          rel="noreferrer"
          aria-label={t.nav.githubAria}
        >
          {t.nav.github}
        </a>
      </nav>
    </header>
  )
}
