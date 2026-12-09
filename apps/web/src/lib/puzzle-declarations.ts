import type { Puzzle, PuzzleAction, PuzzleSensor } from '@ts-dojo/shared'

/** Command signatures shown in the statement and mirrored in the editor. */
export const PUZZLE_ACTION_SIGNATURES: Record<PuzzleAction, string> = {
  move: 'move(): boolean',
  turnLeft: 'turnLeft(): void',
  turnRight: 'turnRight(): void',
  collect: 'collect(): string | null',
  wait: 'wait(): void',
}

export const PUZZLE_SENSOR_SIGNATURES: Record<PuzzleSensor, string> = {
  wallAhead: 'wallAhead(): boolean',
  objectHere: 'objectHere(): string | null',
  atGoal: 'atGoal(): boolean',
  position: 'position(): { x: number; y: number }',
  direction: "direction(): 'north' | 'east' | 'south' | 'west'",
  stepsLeft: 'stepsLeft(): number',
}

/**
 * Declarations for the globals a puzzle injects. Adding them to Monaco keeps
 * autocomplete and diagnostics aligned with the real sandbox.
 */
export function puzzleDeclarations(
  puzzle: Pick<Puzzle, 'actions' | 'sensors'>,
): string {
  return [
    ...puzzle.actions.map((action) => `declare function ${PUZZLE_ACTION_SIGNATURES[action]}`),
    ...puzzle.sensors.map((sensor) => `declare function ${PUZZLE_SENSOR_SIGNATURES[sensor]}`),
    '',
  ].join('\n')
}
