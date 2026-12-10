import Editor, { type OnMount } from '@monaco-editor/react'
import { typescriptDefaults } from 'monaco-editor/languages/features/typescript/register'
import { useEffect, useRef } from 'react'
import { useI18n } from '../../i18n'
import '../../lib/monaco'
import styles from './CodeEditor.module.css'

interface CodeEditorProps {
  value: string
  path: string
  onChange: (value: string) => void
  onRun: () => void
  /** Extra TypeScript declarations for globals injected by the runner. */
  extraLib?: string
  ariaLabel?: string
  loadingLabel?: string
}

export function CodeEditor({
  value,
  path,
  onChange,
  onRun,
  extraLib,
  ariaLabel,
  loadingLabel,
}: CodeEditorProps) {
  const { t } = useI18n()
  const runRef = useRef(onRun)
  runRef.current = onRun
  const extraLibRef = useRef<{ dispose: () => void } | null>(null)

  useEffect(
    () => () => {
      extraLibRef.current?.dispose()
      extraLibRef.current = null
    },
    [],
  )

  const handleMount: OnMount = (editor, monaco) => {
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => runRef.current())

    extraLibRef.current?.dispose()
    extraLibRef.current = null
    if (extraLib) {
      extraLibRef.current = typescriptDefaults.addExtraLib(
        extraLib,
        'puzzle-globals.d.ts',
      )
    }
  }

  return (
    <div className={styles.codeEditor}>
      <Editor
        height="100%"
        path={path}
        language="typescript"
        theme="dojo-dark"
        value={value}
        onChange={(next) => onChange(next ?? '')}
        onMount={handleMount}
        loading={
          <div className={styles.loading}>{loadingLabel ?? t.exercise.editorLoading}</div>
        }
        options={{
          automaticLayout: true,
          fontFamily:
            "'JetBrains Mono', 'Fira Code', ui-monospace, SFMono-Regular, Menlo, monospace",
          fontSize: 13.5,
          lineHeight: 22,
          minimap: { enabled: false },
          padding: { top: 14, bottom: 14 },
          scrollBeyondLastLine: false,
          smoothScrolling: true,
          tabSize: 2,
          insertSpaces: true,
          renderLineHighlight: 'all',
          cursorBlinking: 'smooth',
          scrollbar: { verticalScrollbarSize: 10, horizontalScrollbarSize: 10 },
          overviewRulerLanes: 0,
          hideCursorInOverviewRuler: true,
          contextmenu: false,
          wordWrap: 'on',
          ariaLabel: ariaLabel ?? t.exercise.editorAria,
        }}
      />
    </div>
  )
}
