import { useI18n } from '../../i18n'
import { Button } from '../ui/Button/Button'
import { Eyebrow } from '../ui/Eyebrow/Eyebrow'
import { ProgressBar } from '../ui/ProgressBar/ProgressBar'
import styles from './CatalogHero.module.css'

interface CatalogHeroProps {
  solved: number
  total: number
  onImport: () => void
}

export function CatalogHero({ solved, total, onImport }: CatalogHeroProps) {
  const { t } = useI18n()

  return (
    <section className={styles.hero}>
      <Eyebrow>{t.home.eyebrow}</Eyebrow>
      <h1 className={styles.title}>{t.home.title}</h1>
      <p className={styles.subtitle}>{t.home.subtitle}</p>

      <div className={styles.actions}>
        <ProgressBar solved={solved} total={total} />
        <Button variant="primary" onClick={onImport}>
          {t.home.importExercise}
        </Button>
      </div>
    </section>
  )
}
