import { useCallback, useState } from 'react'

const STORAGE_KEY = 'ts-dojo:results-open'

function readInitial(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

function persist(next: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEY, next ? '1' : '0')
  } catch {
    // Persistence is best effort.
  }
}

export function useResultsPanel() {
  const [isOpen, setIsOpen] = useState(readInitial)

  const open = useCallback(() => {
    setIsOpen(true)
    persist(true)
  }, [])

  const close = useCallback(() => {
    setIsOpen(false)
    persist(false)
  }, [])

  const toggle = useCallback(() => {
    setIsOpen((value) => {
      const next = !value
      persist(next)
      return next
    })
  }, [])

  return { isOpen, open, close, toggle }
}
