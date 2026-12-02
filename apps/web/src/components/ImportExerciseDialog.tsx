import { useEffect, useRef, useState } from 'react'
import { useNavigate, useRouter } from '@tanstack/react-router'
import exampleExercise from '../../../../examples/exercise.example.json'
import { useI18n } from '../i18n'
import { ApiRequestError, createExercise } from '../lib/api'

const MAX_FILE_SIZE = 256 * 1024

export function ImportExerciseDialog({ onClose }: { onClose: () => void }) {
  const { t } = useI18n()
  const router = useRouter()
  const navigate = useNavigate()
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    textareaRef.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  async function handleFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    if (file.size > MAX_FILE_SIZE) {
      setError(t.importDialog.tooLarge)
      return
    }

    setText(await file.text())
    setError(null)
  }

  async function handleSubmit() {
    setError(null)

    let payload: unknown
    try {
      payload = JSON.parse(text)
    } catch {
      setError(t.importDialog.invalidJson)
      return
    }

    setIsSaving(true)
    try {
      const saved = await createExercise(payload)
      await router.invalidate()
      onClose()
      await navigate({
        to: '/exercises/$exerciseId',
        params: { exerciseId: saved.id },
      })
    } catch (error) {
      if (error instanceof ApiRequestError) {
        const details = error.details.length > 0 ? ` ${error.details.join(' ')}` : ''
        setError(`${error.message}${details}`)
      } else {
        const detail = error instanceof Error ? error.message : String(error)
        setError(`${t.importDialog.invalidExercise} ${detail}`)
      }
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div
      className="dialog-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="import-title">
        <header className="dialog__header">
          <h2 id="import-title">{t.importDialog.title}</h2>
          <button
            type="button"
            className="dialog__close"
            onClick={onClose}
            aria-label={t.common.close}
          >
            ×
          </button>
        </header>

        <p className="dialog__description">{t.importDialog.description}</p>

        <textarea
          ref={textareaRef}
          className="dialog__textarea"
          spellCheck={false}
          placeholder={t.importDialog.placeholder}
          value={text}
          onChange={(event) => setText(event.target.value)}
          rows={14}
        />

        {error && (
          <p className="dialog__error" role="alert">
            {error}
          </p>
        )}

        <div className="dialog__tools">
          <button type="button" className="button button--ghost" onClick={() => fileRef.current?.click()}>
            {t.importDialog.chooseFile}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={handleFile}
          />
          <button
            type="button"
            className="button button--ghost"
            onClick={() => {
              setText(JSON.stringify(exampleExercise, null, 2))
              setError(null)
            }}
          >
            {t.importDialog.loadTemplate}
          </button>
        </div>

        <footer className="dialog__footer">
          <button type="button" className="button button--ghost" onClick={onClose}>
            {t.common.cancel}
          </button>
          <button
            type="button"
            className="button button--primary"
            disabled={isSaving || text.trim() === ''}
            onClick={() => void handleSubmit()}
          >
            {isSaving ? t.importDialog.validating : t.importDialog.submit}
          </button>
        </footer>
      </div>
    </div>
  )
}
