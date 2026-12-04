import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { useNavigate, useRouter } from '@tanstack/react-router'
import exampleExercise from '../../../../examples/exercise.example.json'
import { useI18n } from '../i18n'
import { ApiRequestError, createExercise } from '../lib/api'

const MAX_FILE_SIZE = 256 * 1024

export function useImportExercise(onClose: () => void) {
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

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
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

  function loadTemplate() {
    setText(JSON.stringify(exampleExercise, null, 2))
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

  return {
    text,
    setText,
    error,
    isSaving,
    textareaRef,
    fileRef,
    handleFile,
    handleSubmit,
    loadTemplate,
  }
}
