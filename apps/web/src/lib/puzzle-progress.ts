import { useMemo, useSyncExternalStore } from 'react'

const STORAGE_KEY = 'ts-dojo:puzzle-progress:v1'
const CHANGE_EVENT = 'ts-dojo:puzzle-progress-change'

export interface PuzzleProgress {
  code: string | null
  solved: boolean
  updatedAt: number
}

export type PuzzleProgressMap = Record<string, PuzzleProgress>

let memoryRaw = '{}'

function hasStorage(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage != null
  } catch {
    return false
  }
}

function readRaw(): string {
  if (!hasStorage()) return memoryRaw
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? '{}'
  } catch {
    return memoryRaw
  }
}

function parse(raw: string): PuzzleProgressMap {
  try {
    const parsed: unknown = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? (parsed as PuzzleProgressMap) : {}
  } catch {
    return {}
  }
}

function commit(map: PuzzleProgressMap): void {
  memoryRaw = JSON.stringify(map)
  if (hasStorage()) {
    try {
      window.localStorage.setItem(STORAGE_KEY, memoryRaw)
    } catch {
      // No storage available: progress lives in memory only.
    }
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(CHANGE_EVENT))
  }
}

export function getPuzzleProgress(): PuzzleProgressMap {
  return parse(readRaw())
}

export function savePuzzleDraft(id: string, code: string): void {
  const map = getPuzzleProgress()
  const previous = map[id] ?? { code: null, solved: false, updatedAt: 0 }
  map[id] = { ...previous, code, updatedAt: Date.now() }
  commit(map)
}

export function markPuzzleSolved(id: string, solved: boolean): void {
  const map = getPuzzleProgress()
  const previous = map[id] ?? { code: null, solved: false, updatedAt: 0 }
  if (previous.solved === solved) return
  map[id] = { ...previous, solved, updatedAt: Date.now() }
  commit(map)
}

export function clearPuzzleProgress(id: string): void {
  const map = getPuzzleProgress()
  if (!(id in map)) return
  delete map[id]
  commit(map)
}

export function countPuzzlesSolved(progress: PuzzleProgressMap, ids: string[]): number {
  return ids.filter((id) => progress[id]?.solved).length
}

function subscribe(onChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {}
  window.addEventListener(CHANGE_EVENT, onChange)
  window.addEventListener('storage', onChange)
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange)
    window.removeEventListener('storage', onChange)
  }
}

export function usePuzzleProgress(): PuzzleProgressMap {
  const raw = useSyncExternalStore(subscribe, readRaw, () => '{}')
  return useMemo(() => parse(raw), [raw])
}
