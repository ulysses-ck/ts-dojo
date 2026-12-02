import { readFileSync } from 'node:fs'
import type { TestCase } from '@ts-dojo/shared'

/**
 * Runtime prepended to every submission. It is plain CommonJS/JavaScript
 * because it runs inside Piston with the `javascript` runtime; keeping it as a
 * separate file makes it readable and testable without a bundler.
 */
const SANDBOX_SOURCE = readFileSync(new URL('./sandbox.js', import.meta.url), 'utf8')

/** Prefix that separates the harness result from user console output. */
export const RESULT_MARKER = '__TS_DOJO_RESULT__'

export interface ProgramInput {
  /** Code after the language-specific transpile step. */
  code: string
  entry: string
  tests: TestCase[]
}

/** Builds the single file Piston executes for one run. */
export function buildProgram(input: ProgramInput): string {
  const payload = JSON.stringify({
    code: input.code,
    entry: input.entry,
    tests: input.tests,
  })

  return `'use strict'\nconst __TS_DOJO_INPUT__ = ${payload}\n${SANDBOX_SOURCE}\n`
}
