import type { Level, RunResult } from './types'
import type { Submission } from './submissions'

export type Direction = 'north' | 'east' | 'south' | 'west'
export type PuzzleAction = 'move' | 'turnLeft' | 'turnRight' | 'collect' | 'wait'
export type PuzzleSensor =
  | 'wallAhead'
  | 'objectHere'
  | 'atGoal'
  | 'position'
  | 'direction'
  | 'stepsLeft'

export interface PuzzlePoint {
  x: number
  y: number
}

export interface PuzzleStart extends PuzzlePoint {
  direction: Direction
}

export interface PuzzleObject extends PuzzlePoint {
  id: string
  /** Display label; defaults to the id. */
  label?: string
  /** Required objects must be collected; defaults to true. */
  required?: boolean
}

export interface PuzzleWorld {
  width: number
  height: number
  start: PuzzleStart
  goal?: PuzzlePoint
  walls: PuzzlePoint[]
  obstacles: PuzzlePoint[]
  objects: PuzzleObject[]
}

export interface PuzzleRules {
  /** A blocked move fails the "Avoid obstacles" check. Defaults to false. */
  failOnCollision?: boolean
}

/** The subset the engine needs at run time. */
export interface PuzzleRuntime {
  world: PuzzleWorld
  actions: PuzzleAction[]
  sensors: PuzzleSensor[]
  stepLimit: number
  rules: PuzzleRules
}

export interface Puzzle extends PuzzleRuntime {
  id: string
  title: string
  level: Level
  language: string
  tags: string[]
  summary: string
  statement: string
  starter: string
  solution: string
  hints: string[]
  order?: number
}

export type PuzzleOrigin = 'seed' | 'custom'

export interface PuzzleRecord extends Puzzle {
  origin: PuzzleOrigin
}

export interface PuzzleSummary {
  id: string
  title: string
  level: Level
  language: string
  tags: string[]
  summary: string
  stepLimit: number
  checkCount: number
  objectCount: number
  order?: number
  origin: PuzzleOrigin
}

export interface PuzzleDetail extends PuzzleSummary {
  statement: string
  starter: string
  solution?: string
  hints: string[]
  actions: PuzzleAction[]
  sensors: PuzzleSensor[]
  rules: PuzzleRules
  world: PuzzleWorld
}

export interface PuzzleTraceStep {
  /** 0-based action index. */
  index: number
  action: PuzzleAction
  x: number
  y: number
  direction: Direction
  /** A move that hit a wall, an obstacle or the grid edge. */
  blocked?: boolean
  /** The object id collected by this action, if any. */
  collected?: string
}

export interface PuzzleRunResult extends RunResult {
  trace: PuzzleTraceStep[]
}

export interface PuzzleSubmitResponse {
  submission: Submission
  trace: PuzzleTraceStep[]
}
