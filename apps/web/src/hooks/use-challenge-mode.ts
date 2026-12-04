import { useCallback } from 'react'
import { useRouter } from '@tanstack/react-router'
import { setChallenge, useProgress } from '../lib/progress'

/**
 * Reads and toggles the per-exercise challenge flag. The route loader asks for
 * the detail with the same flag, so toggling invalidates the route.
 */
export function useChallengeMode(exerciseId: string) {
  const router = useRouter()
  const progress = useProgress()
  const flag = Boolean(progress[exerciseId]?.challenge)
  const solved = Boolean(progress[exerciseId]?.solved)
  const active = flag && !solved

  const toggle = useCallback(() => {
    if (solved) return
    setChallenge(exerciseId, !flag)
    void router.invalidate()
  }, [exerciseId, flag, router, solved])

  return { flag, solved, active, toggle }
}
