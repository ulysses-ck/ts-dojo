import { useMemo, useSyncExternalStore } from 'react'

const STORAGE_KEY = 'ts-dojo:progress:v1'
const CHANGE_EVENT = 'ts-dojo:progress-change'

export interface ExerciseProgress {
  code: string | null
  solved: boolean
  /** Challenge mode hides test details and the solution until the exercise is solved. */
  challenge?: boolean
  updatedAt: number
}

export type ProgressMap = Record<string, ExerciseProgress>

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

function parse(raw: string): ProgressMap {
  try {
    const parsed: unknown = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? (parsed as ProgressMap) : {}
  } catch {
    return {}
  }
}

function commit(map: ProgressMap): void {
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

export function getProgress(): ProgressMap {
  return parse(readRaw())
}

export function saveDraft(id: string, code: string): void {
  const map = getProgress()
  const previous = map[id] ?? { code: null, solved: false, updatedAt: 0 }
  map[id] = { ...previous, code, updatedAt: Date.now() }
  commit(map)
}

export function markSolved(id: string, solved: boolean): void {
  const map = getProgress()
  const previous = map[id] ?? { code: null, solved: false, updatedAt: 0 }
  if (previous.solved === solved) return
  map[id] = { ...previous, solved, updatedAt: Date.now() }
  commit(map)
}

export function setChallenge(id: string, challenge: boolean): void {
  const map = getProgress()
  const previous = map[id] ?? { code: null, solved: false, updatedAt: 0 }
  if (Boolean(previous.challenge) === challenge) return
  map[id] = { ...previous, challenge, updatedAt: Date.now() }
  commit(map)
}

export function clearProgress(id: string): void {
  const map = getProgress()
  if (!(id in map)) return
  delete map[id]
  commit(map)
}

export function countSolved(progress: ProgressMap, ids: string[]): number {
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

export function useProgress(): ProgressMap {
  const raw = useSyncExternalStore(subscribe, readRaw, () => '{}')
  return useMemo(() => parse(raw), [raw])
}
