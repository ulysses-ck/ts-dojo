import { useEffect } from 'react'
import { saveDraft } from '../lib/progress'

const SAVE_DELAY_MS = 400

/** Persists the editor draft shortly after typing stops. */
export function useDraft(exerciseId: string, code: string) {
  useEffect(() => {
    const timer = setTimeout(() => saveDraft(exerciseId, code), SAVE_DELAY_MS)
    return () => clearTimeout(timer)
  }, [exerciseId, code])
}
