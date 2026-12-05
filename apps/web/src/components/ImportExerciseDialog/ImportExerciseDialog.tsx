import { useI18n } from '../../i18n'
import { useImportExercise } from '../../hooks/use-import-exercise'
import { exerciseGuideUrl } from '../../lib/api'
import { Button } from '../ui/Button/Button'
import styles from './ImportExerciseDialog.module.css'

export function ImportExerciseDialog({ onClose }: { onClose: () => void }) {
  const { t } = useI18n()
  const {
    mode,
    changeMode,
    text,
    setText,
    error,
    isSaving,
    bulkResult,
    progress,
    textareaRef,
    fileRef,
    handleFile,
    handleSubmit,
    loadTemplate,
    close,
  } = useImportExercise(onClose)

  return (
    <div
      className={styles.backdrop}
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close()
      }}
    >
      <div className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby="import-title">
        <header className={styles.header}>
          <h2 id="import-title">{t.importDialog.title}</h2>
          <button
            type="button"
            className={styles.close}
            onClick={close}
            disabled={isSaving}
            aria-label={t.common.close}
          >
            ×
          </button>
        </header>

        <div className={styles.tabs} role="tablist" aria-label={t.importDialog.title}>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'single'}
            className={`${styles.tab}${mode === 'single' ? ` ${styles.tabActive}` : ''}`}
            onClick={() => changeMode('single')}
            disabled={isSaving}
          >
            {t.importDialog.tabSingle}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'bulk'}
            className={`${styles.tab}${mode === 'bulk' ? ` ${styles.tabActive}` : ''}`}
            onClick={() => changeMode('bulk')}
            disabled={isSaving}
          >
            {t.importDialog.tabBulk}
          </button>
        </div>

        <p className={styles.description}>
          {mode === 'bulk' ? t.importDialog.bulkDescription : t.importDialog.description}
        </p>

        <textarea
          ref={textareaRef}
          className={styles.textarea}
          spellCheck={false}
          placeholder={
            mode === 'bulk' ? t.importDialog.bulkPlaceholder : t.importDialog.placeholder
          }
          value={text}
          onChange={(event) => setText(event.target.value)}
          rows={14}
        />

        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}

        {isSaving && mode === 'bulk' && progress && (
          <p className={styles.progress}>
            {t.importDialog.bulkValidating(progress.done, progress.total)}
          </p>
        )}

        {bulkResult && (
          <div className={styles.result}>
            <h3 className={styles.resultTitle}>{t.importDialog.bulkResultTitle}</h3>
            <div className={styles.resultCounts}>
              <span>{t.importDialog.bulkCreated(bulkResult.created.length)}</span>
              <span>{t.importDialog.bulkSkipped(bulkResult.skipped.length)}</span>
              <span>{t.importDialog.bulkFailed(bulkResult.failed.length)}</span>
            </div>
            {bulkResult.failed.length > 0 && (
              <ul className={styles.failures}>
                {bulkResult.failed.map((failure) => (
                  <li key={failure.index}>
                    <strong>{failure.id ?? `#${failure.index + 1}`}</strong> {failure.error}
                    {failure.details.length > 0 && (
                      <span className={styles.failureDetails}>{failure.details.join(' ')}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className={styles.tools}>
          <Button variant="ghost" onClick={() => fileRef.current?.click()} disabled={isSaving}>
            {t.importDialog.chooseFile}
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={handleFile}
          />
          {mode === 'single' && (
            <Button variant="ghost" onClick={loadTemplate} disabled={isSaving}>
              {t.importDialog.loadTemplate}
            </Button>
          )}
          <a className={styles.guide} href={exerciseGuideUrl} target="_blank" rel="noreferrer">
            {t.importDialog.guide}
          </a>
        </div>

        <footer className={styles.footer}>
          <Button variant="ghost" onClick={close} disabled={isSaving}>
            {t.common.cancel}
          </Button>
          <Button
            variant="primary"
            disabled={isSaving || text.trim() === ''}
            onClick={() => void handleSubmit()}
          >
            {isSaving
              ? t.importDialog.validating
              : mode === 'bulk'
                ? t.importDialog.bulkSubmit
                : t.importDialog.submit}
          </Button>
        </footer>
      </div>
    </div>
  )
}
