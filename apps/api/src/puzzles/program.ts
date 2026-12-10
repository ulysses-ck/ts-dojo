import { readFileSync } from 'node:fs'
import type { PuzzleRuntime } from '@ts-dojo/shared'
import { transpileTypeScript } from '../runner/transpile'

/**
 * The engine source is read once and transpiled for the sandbox. It is never
 * imported at runtime by the sandbox, so the embedded copy must stay free of
 * `@ts-dojo/shared` and Node imports.
 */
const ENGINE_SOURCE = readFileSync(new URL('./engine.ts', import.meta.url), 'utf8')
const ENGINE_TRANSPILED = transpileTypeScript(ENGINE_SOURCE)

if (!ENGINE_TRANSPILED.ok) {
  throw new Error(`Could not transpile the puzzle engine: ${ENGINE_TRANSPILED.error}`)
}

const ENGINE_CODE = ENGINE_TRANSPILED.code

export interface BuildPuzzleProgramInput {
  runtime: PuzzleRuntime
  code: string
}

/** Builds the single CommonJS file the sandbox executes for one run. */
export function buildPuzzleProgram(input: BuildPuzzleProgramInput): string {
  const payload = JSON.stringify(input)

  return `'use strict'
const __TS_DOJO_PUZZLE_INPUT__ = ${payload}
const __TS_DOJO_PUZZLE_ENGINE__ = { exports: {} }
;(function (exports, module) {
${ENGINE_CODE}
})(__TS_DOJO_PUZZLE_ENGINE__.exports, __TS_DOJO_PUZZLE_ENGINE__)
__TS_DOJO_PUZZLE_ENGINE__.exports.runPuzzleSandbox(__TS_DOJO_PUZZLE_INPUT__)
`
}
