import { useEffect } from 'react'
import { savePuzzleDraft } from '../lib/puzzle-progress'

const SAVE_DELAY_MS = 400

/** Persists the puzzle editor draft shortly after typing stops. */
export function usePuzzleDraft(puzzleId: string, code: string) {
  useEffect(() => {
    const timer = setTimeout(() => savePuzzleDraft(puzzleId, code), SAVE_DELAY_MS)
    return () => clearTimeout(timer)
  }, [puzzleId, code])
}
