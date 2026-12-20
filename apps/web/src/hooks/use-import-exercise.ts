import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { useNavigate, useRouter } from '@tanstack/react-router'
import type { BulkExerciseResult } from '@ts-dojo/shared'
import exampleExercise from '../../../../examples/exercise.example.json'
import { useI18n } from '../i18n'
import { ApiRequestError, bulkCreateExercises, createExercise } from '../lib/api'
import { parseBulkPayload, runBulkImport } from '../lib/bulk'

const MAX_FILE_SIZE = 256 * 1024
const MAX_BULK_FILE_SIZE = 2 * 1024 * 1024
const BULK_CHUNK_SIZE = 10

export type ImportMode = 'single' | 'bulk'

export interface BulkProgress {
  done: number
  total: number
}

export function useImportExercise(onClose: () => void) {
  const { t } = useI18n()
  const router = useRouter()
  const navigate = useNavigate()
  const [mode, setMode] = useState<ImportMode>('single')
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [bulkResult, setBulkResult] = useState<BulkExerciseResult | null>(null)
  const [progress, setProgress] = useState<BulkProgress | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const isSavingRef = useRef(false)

  useEffect(() => {
    textareaRef.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSavingRef.current) onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  function describeError(error: unknown): string {
    if (error instanceof ApiRequestError) {
      const details = error.details.length > 0 ? ` ${error.details.join(' ')}` : ''
      return `${error.message}${details}`
    }
    const detail = error instanceof Error ? error.message : String(error)
    return `${t.importDialog.invalidExercise} ${detail}`
  }

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    const limit = mode === 'bulk' ? MAX_BULK_FILE_SIZE : MAX_FILE_SIZE
    if (file.size > limit) {
      setError(mode === 'bulk' ? t.importDialog.tooLargeBulk : t.importDialog.tooLarge)
      return
    }

    setText(await file.text())
    setError(null)
  }

  function loadTemplate() {
    setText(JSON.stringify(exampleExercise, null, 2))
    setError(null)
  }

  function changeMode(next: ImportMode) {
    if (isSavingRef.current) return
    setMode(next)
    setError(null)
    setBulkResult(null)
    setProgress(null)
  }

  function close() {
    if (isSavingRef.current) return
    onClose()
  }

  async function handleBulkSubmit(): Promise<void> {
    const parsed = parseBulkPayload(text)
    if (!parsed.ok) {
      setError(
        parsed.error === 'invalid-json'
          ? t.importDialog.invalidJson
          : parsed.error === 'empty'
            ? t.importDialog.bulkEmpty
            : t.importDialog.bulkInvalidShape,
      )
      return
    }

    setIsSaving(true)
    isSavingRef.current = true
    setBulkResult(null)
    setProgress({ done: 0, total: parsed.exercises.length })

    try {
      const outcome = await runBulkImport(
        parsed.exercises,
        {
          create: bulkCreateExercises,
          invalidate: () => router.invalidate(),
          onProgress: (done, total) => setProgress({ done, total }),
        },
        BULK_CHUNK_SIZE,
      )

      if (outcome.result.total > 0) setBulkResult(outcome.result)
      if (outcome.error) setError(describeError(outcome.error))
    } catch (error) {
      setError(describeError(error))
    } finally {
      setIsSaving(false)
      isSavingRef.current = false
    }
  }

  async function handleSubmit() {
    setError(null)

    if (mode === 'bulk') {
      await handleBulkSubmit()
      return
    }

    let payload: unknown
    try {
      payload = JSON.parse(text)
    } catch {
      setError(t.importDialog.invalidJson)
      return
    }

    setIsSaving(true)
    isSavingRef.current = true
    try {
      const saved = await createExercise(payload)
      await router.invalidate()
      onClose()
      await navigate({
        to: '/exercises/$exerciseId',
        params: { exerciseId: saved.id },
      })
    } catch (error) {
      setError(describeError(error))
    } finally {
      setIsSaving(false)
      isSavingRef.current = false
    }
  }

  return {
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
  }
}
