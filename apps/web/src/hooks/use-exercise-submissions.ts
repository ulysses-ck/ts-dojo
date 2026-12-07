import { useCallback, useEffect, useRef, useState } from 'react'
import type { SubmissionSummary } from '@ts-dojo/shared'
import { clearExerciseSubmissions, listExerciseSubmissions } from '../lib/api'

const PAGE_SIZE = 50

export interface ExerciseSubmissionsState {
  items: SubmissionSummary[]
  total: number
  isLoading: boolean
  isLoadingMore: boolean
  error: string | null
  hasMore: boolean
  selectedId: string | null
  select: (id: string) => void
  loadMore: () => Promise<void>
  refresh: () => Promise<void>
  clear: () => Promise<void>
}

/**
 * Loads one exercise's submissions newest first. The first page is fetched
 * only when the history panel is enabled; the list is kept afterwards so
 * switching panels does not lose it. Every request carries an id so a slow
 * response cannot overwrite a newer one.
 */
export function useExerciseSubmissions(
  exerciseId: string,
  { enabled }: { enabled: boolean },
): ExerciseSubmissionsState {
  const [items, setItems] = useState<SubmissionSummary[]>([])
  const [total, setTotal] = useState(0)
  const [isLoading, setIsLoading] = useState(false)
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const requestIdRef = useRef(0)
  const loadedRef = useRef(false)
  const itemsRef = useRef(items)
  itemsRef.current = items

  const loadPage = useCallback(
    async (offset: number, replace: boolean) => {
      const requestId = requestIdRef.current + 1
      requestIdRef.current = requestId
      setError(null)
      if (replace) {
        setIsLoading(true)
        setIsLoadingMore(false)
      } else {
        setIsLoadingMore(true)
      }

      try {
        const page = await listExerciseSubmissions(exerciseId, {
          limit: PAGE_SIZE,
          offset,
        })
        if (requestId !== requestIdRef.current) return

        setItems((current) => {
          if (replace) return page.items
          const seen = new Set(current.map((item) => item.id))
          return [...current, ...page.items.filter((item) => !seen.has(item.id))]
        })
        setTotal(page.total)
        loadedRef.current = true
      } catch (caught) {
        if (requestId !== requestIdRef.current) return
        setError(caught instanceof Error ? caught.message : String(caught))
      } finally {
        if (requestId === requestIdRef.current) {
          setIsLoading(false)
          setIsLoadingMore(false)
        }
      }
    },
    [exerciseId],
  )

  const refresh = useCallback(async () => {
    await loadPage(0, true)
  }, [loadPage])

  const loadMore = useCallback(async () => {
    if (isLoading || isLoadingMore) return
    if (itemsRef.current.length >= total) return
    await loadPage(itemsRef.current.length, false)
  }, [isLoading, isLoadingMore, loadPage, total])

  useEffect(() => {
    if (!enabled || loadedRef.current) return
    void loadPage(0, true)
  }, [enabled, loadPage])

  const select = useCallback((id: string) => setSelectedId(id), [])

  const clear = useCallback(async () => {
    const requestId = requestIdRef.current + 1
    requestIdRef.current = requestId
    setIsLoading(true)
    setError(null)

    try {
      await clearExerciseSubmissions(exerciseId)
      if (requestId !== requestIdRef.current) return
      setItems([])
      setTotal(0)
      setSelectedId(null)
      loadedRef.current = true
    } catch (caught) {
      if (requestId !== requestIdRef.current) return
      setError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      if (requestId === requestIdRef.current) setIsLoading(false)
    }
  }, [exerciseId])

  return {
    items,
    total,
    isLoading,
    isLoadingMore,
    error,
    hasMore: items.length < total,
    selectedId,
    select,
    loadMore,
    refresh,
    clear,
  }
}
