import { useCallback, useState } from 'react'

export type WorkspacePanel = 'results' | 'history' | null

const STORAGE_KEY = 'ts-dojo:workspace-panel'
const LEGACY_KEY = 'ts-dojo:results-open'

function readInitial(): WorkspacePanel {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored === 'results' || stored === 'history') return stored
    // Migrate the previous boolean key: an open Results panel stays open.
    if (localStorage.getItem(LEGACY_KEY) === '1') return 'results'
    return null
  } catch {
    return null
  }
}

function persist(next: WorkspacePanel): void {
  try {
    if (next === null) {
      localStorage.removeItem(STORAGE_KEY)
    } else {
      localStorage.setItem(STORAGE_KEY, next)
    }
    localStorage.removeItem(LEGACY_KEY)
  } catch {
    // Persistence is best effort.
  }
}

/**
 * Keeps at most one right-hand panel open and remembers the choice across
 * reloads. Closing the panel clears the stored value.
 */
export function useWorkspacePanel() {
  const [panel, setPanel] = useState<WorkspacePanel>(readInitial)

  const openResults = useCallback(() => {
    setPanel('results')
    persist('results')
  }, [])

  const openHistory = useCallback(() => {
    setPanel('history')
    persist('history')
  }, [])

  const toggleResults = useCallback(() => {
    setPanel((current) => {
      const next = current === 'results' ? null : 'results'
      persist(next)
      return next
    })
  }, [])

  const toggleHistory = useCallback(() => {
    setPanel((current) => {
      const next = current === 'history' ? null : 'history'
      persist(next)
      return next
    })
  }, [])

  const close = useCallback(() => {
    setPanel(null)
    persist(null)
  }, [])

  return { panel, openResults, openHistory, toggleResults, toggleHistory, close }
}
