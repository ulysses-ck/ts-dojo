import { useCallback, useEffect, useMemo, useState } from 'react'
import type { PuzzleRuntime, PuzzleTraceStep } from '@ts-dojo/shared'
import { buildFrames, type PuzzleFrame } from './replay'

const STEP_MS = 220
const SPEEDS = [1, 2, 4] as const

export type ReplaySpeed = (typeof SPEEDS)[number]

export interface PuzzleReplay {
  frame: PuzzleFrame
  total: number
  isPlaying: boolean
  speed: ReplaySpeed
  play: () => void
  pause: () => void
  restart: () => void
  skipToEnd: () => void
  setSpeed: (speed: ReplaySpeed) => void
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * Plays the trace at 220ms per step scaled by speed. A new trace restarts the
 * replay; with reduced motion it jumps straight to the final frame.
 */
export function usePuzzleReplay(
  trace: PuzzleTraceStep[],
  runtime: PuzzleRuntime,
): PuzzleReplay {
  const frames = useMemo(() => buildFrames(runtime, trace), [runtime, trace])
  const last = frames.length - 1
  const [index, setIndex] = useState(0)
  const [isPlaying, setIsPlaying] = useState(false)
  const [speed, setSpeed] = useState<ReplaySpeed>(1)

  useEffect(() => {
    if (prefersReducedMotion()) {
      setIndex(last)
      setIsPlaying(false)
      return
    }
    setIndex(0)
    setIsPlaying(last > 0)
  }, [trace, last])

  useEffect(() => {
    if (!isPlaying) return
    if (index >= last) {
      setIsPlaying(false)
      return
    }

    const timer = window.setTimeout(() => {
      setIndex((current) => Math.min(current + 1, last))
    }, STEP_MS / speed)

    return () => window.clearTimeout(timer)
  }, [index, isPlaying, last, speed])

  const play = useCallback(() => {
    if (last === 0) return
    setIndex((current) => (current >= last ? 0 : current))
    setIsPlaying(true)
  }, [last])

  const pause = useCallback(() => setIsPlaying(false), [])

  const restart = useCallback(() => {
    setIndex(0)
    setIsPlaying(last > 0)
  }, [last])

  const skipToEnd = useCallback(() => {
    setIndex(last)
    setIsPlaying(false)
  }, [last])

  return {
    frame: frames[Math.max(0, Math.min(index, last))],
    total: last,
    isPlaying,
    speed,
    play,
    pause,
    restart,
    skipToEnd,
    setSpeed,
  }
}
