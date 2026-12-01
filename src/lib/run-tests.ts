import ts from 'typescript'
import { deepEqual } from './deep-equal'
import { formatValue } from './format-value'
import type { CaseResult, RunResult, TestCase } from './types'

type Solve = (...args: unknown[]) => unknown

interface SandboxConsole {
  log: (...args: unknown[]) => void
  info: (...args: unknown[]) => void
  warn: (...args: unknown[]) => void
  error: (...args: unknown[]) => void
  debug: (...args: unknown[]) => void
}

const COMPILER_OPTIONS: ts.CompilerOptions = {
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.CommonJS,
  esModuleInterop: true,
  strict: false,
  newLine: ts.NewLineKind.LineFeed,
}

/**
 * Transpiles and runs the user's code against the exercise cases.
 *
 * Meant to run inside a Web Worker (or in Node during tests): there is no
 * network, DOM or module access, and the hard isolation against infinite loops
 * comes from the caller terminating the worker.
 */
export async function executeSolution(options: {
  code: string
  entry: string
  tests: TestCase[]
  onCaseStart?: (name: string) => void
}): Promise<RunResult> {
  const startedAt = now()
  const logs: string[] = []
  const sandboxConsole = createConsole(logs)

  const compiled = ts.transpileModule(options.code, {
    compilerOptions: COMPILER_OPTIONS,
    fileName: 'solucion.ts',
    reportDiagnostics: true,
  })

  const diagnostics = (compiled.diagnostics ?? []).filter(
    (diagnostic) => diagnostic.category === ts.DiagnosticCategory.Error,
  )

  if (diagnostics.length > 0) {
    return {
      kind: 'compile-error',
      cases: [],
      logs,
      durationMs: now() - startedAt,
      error: diagnostics.map(formatDiagnostic).join('\n'),
    }
  }

  let solve: unknown

  try {
    const module = { exports: {} as Record<string, unknown> }
    const factory = new Function('exports', 'module', 'console', compiled.outputText)
    factory(module.exports, module, sandboxConsole)
    solve = module.exports[options.entry]
  } catch (error) {
    return {
      kind: 'worker-error',
      cases: [],
      logs,
      durationMs: now() - startedAt,
      error: `The code failed while loading: ${formatError(error)}`,
    }
  }

  if (typeof solve !== 'function') {
    return {
      kind: 'worker-error',
      cases: [],
      logs,
      durationMs: now() - startedAt,
      error: `Could not find the exported function "${options.entry}".`,
    }
  }

  const cases: CaseResult[] = []

  for (const test of options.tests) {
    options.onCaseStart?.(test.name)
    const caseStartedAt = now()
    let actual: unknown
    let thrown: unknown
    let didThrow = false

    try {
      actual = await runCase(solve as Solve, test, sandboxConsole, options.entry)
    } catch (error) {
      didThrow = true
      thrown = error
    }

    cases.push(evaluateCase(test, { value: actual, didThrow, error: thrown }, now() - caseStartedAt))
  }

  return {
    kind: 'ok',
    cases,
    logs,
    durationMs: now() - startedAt,
  }
}

async function runCase(
  solve: Solve,
  test: TestCase,
  sandboxConsole: SandboxConsole,
  entry: string,
): Promise<unknown> {
  if (test.run) {
    // Expose the function under its exported name too, so cases read naturally.
    const runner = new Function(
      'solve',
      'console',
      `const ${entry} = solve;\nreturn (async () => {\n${test.run}\n})()`,
    ) as (solve: Solve, console: SandboxConsole) => Promise<unknown>
    return await runner(solve, sandboxConsole)
  }

  return await solve(...(test.args ?? []))
}

function evaluateCase(
  test: TestCase,
  outcome: { value: unknown; didThrow: boolean; error: unknown },
  durationMs: number,
): CaseResult {
  const { value: actual, didThrow, error: thrown } = outcome

  if (test.throws) {
    if (!didThrow) {
      return {
        name: test.name,
        status: 'fail',
        durationMs,
        received: formatValue(actual),
        message: 'The function was expected to throw an error.',
      }
    }

    const message = formatError(thrown)

    if (test.throws === true || message.includes(test.throws)) {
      return { name: test.name, status: 'pass', durationMs }
    }

    return {
      name: test.name,
      status: 'fail',
      durationMs,
      message: `The thrown error does not mention "${test.throws}". Received: ${message}`,
    }
  }

  if (didThrow) {
    return {
      name: test.name,
      status: 'error',
      durationMs,
      message: formatError(thrown),
    }
  }

  if (deepEqual(actual, test.expected)) {
    return { name: test.name, status: 'pass', durationMs }
  }

  return {
    name: test.name,
    status: 'fail',
    durationMs,
    expected: formatValue(test.expected),
    received: formatValue(actual),
    message: 'The returned value does not match the expected one.',
  }
}

function createConsole(logs: string[]): SandboxConsole {
  const capture = (...args: unknown[]) => {
    logs.push(args.map((arg) => (typeof arg === 'string' ? arg : formatValue(arg))).join(' '))
    if (logs.length > 200) logs.shift()
  }

  return { log: capture, info: capture, warn: capture, error: capture, debug: capture }
}

function formatDiagnostic(diagnostic: ts.Diagnostic): string {
  const message = ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n')
  if (diagnostic.file && diagnostic.start !== undefined) {
    const position = diagnostic.file.getLineAndCharacterOfPosition(diagnostic.start)
    return `Line ${position.line + 1}:${position.character + 1} — ${message}`
  }
  return message
}

export function formatError(error: unknown): string {
  if (error instanceof Error) {
    return `${error.name}: ${error.message}`
  }
  return `Thrown ${formatValue(error)}`
}

function now(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now()
}
