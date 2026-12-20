import type { Puzzle, PuzzleRunResult } from '@ts-dojo/shared'
import { badRequest } from '../errors'
import { runPuzzle } from './run-puzzle'

/**
 * Ingestion gate: a custom puzzle is stored only after its reference solution
 * passes every check and its starter does not. Both runs go through Piston, so
 * a broken world or program is rejected before it reaches the database.
 */
export async function validatePuzzle(puzzle: Puzzle): Promise<void> {
  if (!puzzle.solution.trim()) {
    throw badRequest('The "solution" field is required to validate a puzzle.', [
      'Provide a reference solution that passes every check.',
    ])
  }

  const solution = await runPuzzle(puzzle, puzzle.solution)
  if (solution.kind !== 'ok') {
    throw badRequest('The reference solution could not be executed.', [describeRun(solution)])
  }

  const failures = solution.cases.filter((check) => check.status !== 'pass')
  if (failures.length > 0) {
    throw badRequest(
      'The reference solution does not pass every check.',
      failures.map(describeCase),
    )
  }

  const starter = await runPuzzle(puzzle, puzzle.starter)
  const starterPassed =
    starter.kind === 'ok' &&
    starter.cases.length > 0 &&
    starter.cases.every((check) => check.status === 'pass')

  if (starterPassed) {
    throw badRequest('The starter code already passes every check.', [
      'The puzzle would be solved before the learner writes any code.',
    ])
  }
}

function describeRun(result: PuzzleRunResult): string {
  if (result.error) return result.error
  const failed = result.cases.filter((check) => check.status !== 'pass')
  return failed.length > 0
    ? failed.map(describeCase).join('\n')
    : `The run ended with status "${result.kind}".`
}

function describeCase(check: PuzzleRunResult['cases'][number]): string {
  const details = [`"${check.name ?? 'check'}" ${check.status}`]
  if (check.message) details.push(check.message)
  return details.join(' — ')
}
