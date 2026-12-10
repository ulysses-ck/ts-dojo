import { useCallback, useEffect, useRef, useState } from 'react'
import type { Submission, SubmissionSummary, SubmissionTargetKind } from '@ts-dojo/shared'
import {
  ApiRequestError,
  clearSubmissions,
  getSubmission,
  listSubmissions,
} from '../lib/api'

const PAGE_SIZE = 50

export interface TargetSubmissionsState {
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
  detail: Submission | null
  isDetailLoading: boolean
  detailError: string | null
  detailNotFound: boolean
  getDetail: (id: string) => Promise<Submission | null>
}

interface UseTargetSubmissionsArgs {
  targetKind: SubmissionTargetKind
  targetId: string
  enabled: boolean
}

/**
 * Loads one target's submissions newest first. The first page is fetched only
 * when the history panel is enabled; the list is kept afterwards so switching
 * panels does not lose it. Every request carries an id so a slow response
 * cannot overwrite a newer one. Details are cached by submission id because
 * submissions are immutable.
 */
export function useTargetSubmissions({
  targetKind,
  targetId,
  enabled,
}: UseTargetSubmissionsArgs): TargetSubmissionsState {
  const [items, setItems] = useState<SubmissionSummary[]>([])
  const [total, setTotal] = useState(0)
  const [isLoading, setIsLoading] = useState(false)
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const [detail, setDetail] = useState<Submission | null>(null)
  const [isDetailLoading, setIsDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState<string | null>(null)
  const [detailNotFound, setDetailNotFound] = useState(false)

  const requestIdRef = useRef(0)
  const detailRequestIdRef = useRef(0)
  const detailCacheRef = useRef(new Map<string, Submission>())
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
        const page = await listSubmissions(targetKind, targetId, {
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
    [targetKind, targetId],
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

  const select = useCallback((id: string) => {
    // Invalidate any in-flight detail request so it cannot replace this pick.
    detailRequestIdRef.current += 1
    const cached = detailCacheRef.current.get(id)
    setSelectedId(id)
    setDetail(cached ?? null)
    setDetailError(null)
    setDetailNotFound(false)
    setIsDetailLoading(!cached)
  }, [])

  /** Returns a cached submission or fetches it, without touching the selection. */
  const getDetail = useCallback(async (id: string): Promise<Submission | null> => {
    const cached = detailCacheRef.current.get(id)
    if (cached) return cached

    try {
      const submission = await getSubmission(id)
      detailCacheRef.current.set(id, submission)
      return submission
    } catch {
      return null
    }
  }, [])

  useEffect(() => {
    if (!selectedId) {
      detailRequestIdRef.current += 1
      setDetail(null)
      setDetailError(null)
      setDetailNotFound(false)
      setIsDetailLoading(false)
      return
    }

    const cached = detailCacheRef.current.get(selectedId)
    if (cached) {
      detailRequestIdRef.current += 1
      setDetail(cached)
      setDetailError(null)
      setDetailNotFound(false)
      setIsDetailLoading(false)
      return
    }

    const requestId = detailRequestIdRef.current + 1
    detailRequestIdRef.current = requestId
    setDetail(null)
    setDetailError(null)
    setDetailNotFound(false)
    setIsDetailLoading(true)

    getSubmission(selectedId)
      .then((submission) => {
        if (requestId !== detailRequestIdRef.current) return
        detailCacheRef.current.set(selectedId, submission)
        setDetail(submission)
      })
      .catch((caught) => {
        if (requestId !== detailRequestIdRef.current) return
        if (caught instanceof ApiRequestError && caught.status === 404) {
          setDetailNotFound(true)
          return
        }
        setDetailError(caught instanceof Error ? caught.message : String(caught))
      })
      .finally(() => {
        if (requestId === detailRequestIdRef.current) setIsDetailLoading(false)
      })
  }, [selectedId])

  const clear = useCallback(async () => {
    const requestId = requestIdRef.current + 1
    requestIdRef.current = requestId
    setIsLoading(true)
    setError(null)

    try {
      await clearSubmissions(targetKind, targetId)
      if (requestId !== requestIdRef.current) return
      detailCacheRef.current.clear()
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
  }, [targetKind, targetId])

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
    detail,
    isDetailLoading,
    detailError,
    detailNotFound,
    getDetail,
  }
}
