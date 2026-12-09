import { Link } from '@tanstack/react-router'
import { useI18n } from '../../i18n'
import styles from './AppHeader.module.css'

export function AppHeader() {
  const { t } = useI18n()

  return (
    <header className={styles.header}>
      <Link to="/exercises" className={styles.brand}>
        <span className={styles.brandMark} aria-hidden="true">
          {'{ }'}
        </span>
        <span className={styles.brandName}>{t.brand}</span>
      </Link>

      <nav className={styles.nav} aria-label={t.nav.main}>
        <Link to="/exercises" className={styles.navLink}>
          {t.nav.exercises}
        </Link>
        <Link to="/puzzles" className={styles.navLink}>
          {t.nav.puzzles}
        </Link>
        <a
          className={`${styles.navLink} ${styles.navLinkMuted}`}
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
