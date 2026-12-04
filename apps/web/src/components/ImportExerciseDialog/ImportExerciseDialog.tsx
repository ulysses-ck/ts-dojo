import { useI18n } from '../../i18n'
import { useImportExercise } from '../../hooks/use-import-exercise'
import { Button } from '../ui/Button/Button'
import styles from './ImportExerciseDialog.module.css'

export function ImportExerciseDialog({ onClose }: { onClose: () => void }) {
  const { t } = useI18n()
  const {
    text,
    setText,
    error,
    isSaving,
    textareaRef,
    fileRef,
    handleFile,
    handleSubmit,
    loadTemplate,
  } = useImportExercise(onClose)

  return (
    <div
      className={styles.backdrop}
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby="import-title">
        <header className={styles.header}>
          <h2 id="import-title">{t.importDialog.title}</h2>
          <button
            type="button"
            className={styles.close}
            onClick={onClose}
            aria-label={t.common.close}
          >
            ×
          </button>
        </header>

        <p className={styles.description}>{t.importDialog.description}</p>

        <textarea
          ref={textareaRef}
          className={styles.textarea}
          spellCheck={false}
          placeholder={t.importDialog.placeholder}
          value={text}
          onChange={(event) => setText(event.target.value)}
          rows={14}
        />

        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}

        <div className={styles.tools}>
          <Button variant="ghost" onClick={() => fileRef.current?.click()}>
            {t.importDialog.chooseFile}
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={handleFile}
          />
          <Button variant="ghost" onClick={loadTemplate}>
            {t.importDialog.loadTemplate}
          </Button>
        </div>

        <footer className={styles.footer}>
          <Button variant="ghost" onClick={onClose}>
            {t.common.cancel}
          </Button>
          <Button
            variant="primary"
            disabled={isSaving || text.trim() === ''}
            onClick={() => void handleSubmit()}
          >
            {isSaving ? t.importDialog.validating : t.importDialog.submit}
          </Button>
        </footer>
      </div>
    </div>
  )
}
