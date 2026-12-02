import * as monaco from 'monaco-editor'
import {
  ModuleKind,
  ScriptTarget,
  typescriptDefaults,
} from 'monaco-editor/languages/features/typescript/register'
import { loader } from '@monaco-editor/react'
import editorWorker from 'monaco-editor/editor/editor.worker?worker'
import tsWorker from 'monaco-editor/language/typescript/ts.worker?worker'

interface MonacoEnvironment {
  getWorker(workerId: string, label: string): Worker
}

const environment: MonacoEnvironment = {
  getWorker(_workerId, label) {
    if (label === 'typescript' || label === 'javascript') {
      return new tsWorker()
    }
    return new editorWorker()
  },
}

;(self as unknown as { MonacoEnvironment: MonacoEnvironment }).MonacoEnvironment = environment

// Use the locally bundled Monaco instead of the default CDN loader.
loader.config({ monaco })

typescriptDefaults.setCompilerOptions({
  target: ScriptTarget.ES2020,
  lib: ['es2020'],
  strict: true,
  noEmit: true,
  allowNonTsExtensions: true,
  module: ModuleKind.ESNext,
})

typescriptDefaults.setDiagnosticsOptions({
  noSemanticValidation: false,
  noSyntaxValidation: false,
})

monaco.editor.defineTheme('dojo-dark', {
  base: 'vs-dark',
  inherit: true,
  rules: [
    { token: 'comment', foreground: '6b7a90', fontStyle: 'italic' },
    { token: 'keyword', foreground: 'ff7b72' },
    { token: 'string', foreground: 'a5d6a7' },
    { token: 'number', foreground: '79c0ff' },
    { token: 'type.identifier', foreground: 'ffa657' },
    { token: 'identifier', foreground: 'e6edf3' },
  ],
  colors: {
    'editor.background': '#0d1117',
    'editor.foreground': '#e6edf3',
    'editorLineNumber.foreground': '#3d4759',
    'editorLineNumber.activeForeground': '#8b98ab',
    'editor.selectionBackground': '#264f78',
    'editor.lineHighlightBackground': '#11161f',
    'editorCursor.foreground': '#7ee787',
    'editorIndentGuide.background1': '#1c2430',
    'editorWidget.background': '#11161f',
    'editorSuggestWidget.background': '#11161f',
    'editorSuggestWidget.border': '#222b3a',
    'editorSuggestWidget.selectedBackground': '#1c2430',
  },
})
