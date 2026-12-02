import ts from 'typescript'

const COMPILER_OPTIONS: ts.CompilerOptions = {
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.CommonJS,
  esModuleInterop: true,
  strict: false,
  newLine: ts.NewLineKind.LineFeed,
}

export type TranspileOutcome = { ok: true; code: string } | { ok: false; error: string }

/**
 * Transpiles TypeScript to CommonJS. Only syntax diagnostics are reported:
 * exercises are snippets, so type-checking them would require a full program
 * and would reject valid JavaScript conventions.
 */
export function transpileTypeScript(source: string): TranspileOutcome {
  const compiled = ts.transpileModule(source, {
    compilerOptions: COMPILER_OPTIONS,
    fileName: 'solution.ts',
    reportDiagnostics: true,
  })

  const diagnostics = (compiled.diagnostics ?? []).filter(
    (diagnostic) => diagnostic.category === ts.DiagnosticCategory.Error,
  )

  if (diagnostics.length > 0) {
    return { ok: false, error: diagnostics.map(formatDiagnostic).join('\n') }
  }

  return { ok: true, code: compiled.outputText }
}

function formatDiagnostic(diagnostic: ts.Diagnostic): string {
  const message = ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n')
  if (diagnostic.file && diagnostic.start !== undefined) {
    const position = diagnostic.file.getLineAndCharacterOfPosition(diagnostic.start)
    return `Line ${position.line + 1}:${position.character + 1} — ${message}`
  }
  return message
}
