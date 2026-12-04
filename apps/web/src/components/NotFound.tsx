import { Link } from '@tanstack/react-router'
import { useI18n } from '../i18n'
import { buttonClassName } from './ui/Button/Button'
import { StatePage } from './ui/StatePage/StatePage'

export function NotFound() {
  const { t } = useI18n()

  return (
    <StatePage eyebrow="404" title={t.notFound.title} description={t.notFound.description}>
      <Link to="/exercises" className={buttonClassName('primary')}>
        {t.notFound.back}
      </Link>
    </StatePage>
  )
}
