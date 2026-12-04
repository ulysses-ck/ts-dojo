import { useCallback, useState } from 'react'

const STORAGE_KEY = 'ts-dojo:sidebar-compact'

export function useSidebarCollapsed() {
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) === '1'
    } catch {
      return false
    }
  })

  const toggle = useCallback(() => {
    setCollapsed((value) => {
      const next = !value
      try {
        localStorage.setItem(STORAGE_KEY, next ? '1' : '0')
      } catch {
        // Persistence is best effort.
      }
      return next
    })
  }, [])

  return { collapsed, toggle }
}
