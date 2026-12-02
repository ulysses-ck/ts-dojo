import type { Exercise, RunResult } from '@ts-dojo/shared'
import { badRequest } from '../errors'
import { runExercise } from '../runner/run-exercise'

/**
 * Ingestion gate: an exercise is stored only after its reference solution
 * passes every case and its starter does not. Both runs go through the same
 * runner the learner will use, so content cannot rot silently.
 */
export async function validateExercise(exercise: Exercise): Promise<void> {
  if (!exercise.solution?.trim()) {
    throw badRequest('The "solution" field is required to validate an exercise.', [
      'Provide a reference solution that passes every test case.',
    ])
  }

  const solution = await runReference(exercise, exercise.solution)
  if (solution.kind !== 'ok') {
    throw badRequest('The reference solution could not be executed.', [describeRun(solution)])
  }

  const solutionFailures = solution.cases.filter((test) => test.status !== 'pass')
  if (solutionFailures.length > 0) {
    throw badRequest(
      'The reference solution does not pass every test case.',
      solutionFailures.map(describeCase),
    )
  }

  const starter = await runReference(exercise, exercise.starter)
  const starterPassed =
    starter.kind === 'ok' &&
    starter.cases.length === exercise.tests.length &&
    starter.cases.every((test) => test.status === 'pass')

  if (starterPassed) {
    throw badRequest('The starter code already passes every test case.', [
      'The exercise would be solved before the learner writes any code.',
    ])
  }
}

function runReference(exercise: Exercise, code: string): Promise<RunResult> {
  return runExercise(
    { language: exercise.language, entry: exercise.entry, tests: exercise.tests },
    code,
  )
}

function describeRun(result: RunResult): string {
  if (result.error) return result.error
  const failed = result.cases.filter((test) => test.status !== 'pass')
  return failed.length > 0
    ? failed.map(describeCase).join('\n')
    : `The run ended with status "${result.kind}".`
}

function describeCase(test: RunResult['cases'][number]): string {
  const details = [`"${test.name}" ${test.status}`]
  if (test.expected !== undefined) details.push(`expected ${test.expected}`)
  if (test.received !== undefined) details.push(`received ${test.received}`)
  if (test.message) details.push(test.message)
  return details.join(' — ')
}
