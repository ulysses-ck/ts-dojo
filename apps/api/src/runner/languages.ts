import { transpileTypeScript, type TranspileOutcome } from './transpile'

/**
 * Language contract for the runner.
 *
 * Adding a language means adding an entry here: how to turn submitted source
 * into a file Piston can execute, and which Piston runtime/version to ask for.
 * The API, database and harness stay unchanged.
 */
export interface LanguageRunner {
  id: string
  /** Piston runtime name, e.g. `javascript`. */
  pistonLanguage: string
  /** Piston runtime version, or `*` for the only installed one. */
  pistonVersion: string
  /** File name Piston receives. */
  fileName: string
  transpile(source: string): TranspileOutcome
}

const RUNNERS: readonly LanguageRunner[] = [
  {
    id: 'typescript',
    pistonLanguage: 'javascript',
    pistonVersion: '*',
    fileName: 'main.js',
    transpile: transpileTypeScript,
  },
]

export const SUPPORTED_LANGUAGES: readonly string[] = RUNNERS.map((runner) => runner.id)

export class UnsupportedLanguageError extends Error {
  constructor(language: string) {
    super(
      `The language "${language}" is not supported. Available languages: ${SUPPORTED_LANGUAGES.join(', ')}.`,
    )
    this.name = 'UnsupportedLanguageError'
  }
}

export function getLanguageRunner(language: string): LanguageRunner {
  const runner = RUNNERS.find((candidate) => candidate.id === language)
  if (!runner) throw new UnsupportedLanguageError(language)
  return runner
}
