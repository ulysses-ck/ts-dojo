import type {
  Direction,
  PuzzleAction,
  PuzzleRuntime,
  PuzzleTraceStep,
} from '@ts-dojo/shared'

export interface PuzzleFrame {
  /** Position in the frame list: 0 is the world start, N is after trace step N-1. */
  index: number
  x: number
  y: number
  direction: Direction
  collected: string[]
  blocked: boolean
  action?: PuzzleAction
}

/**
 * Converts the authoritative trace into renderable frames. Frame 0 is the
 * world start; every trace step appends the state after that action.
 */
export function buildFrames(runtime: PuzzleRuntime, trace: PuzzleTraceStep[]): PuzzleFrame[] {
  const frames: PuzzleFrame[] = [
    {
      index: 0,
      x: runtime.world.start.x,
      y: runtime.world.start.y,
      direction: runtime.world.start.direction,
      collected: [],
      blocked: false,
    },
  ]

  for (const step of trace) {
    const previous = frames[frames.length - 1]
    frames.push({
      index: frames.length,
      x: step.x,
      y: step.y,
      direction: step.direction,
      collected: step.collected ? [...previous.collected, step.collected] : [...previous.collected],
      blocked: step.blocked === true,
      action: step.action,
    })
  }

  return frames
}

export function frameAt(
  runtime: PuzzleRuntime,
  trace: PuzzleTraceStep[],
  frame: number,
): PuzzleFrame {
  const frames = buildFrames(runtime, trace)
  const index = Math.max(0, Math.min(Math.trunc(frame), frames.length - 1))
  return frames[index]
}
