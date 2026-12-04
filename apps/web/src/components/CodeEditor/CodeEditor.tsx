import Editor, { type OnMount } from '@monaco-editor/react'
import { useRef } from 'react'
import { useI18n } from '../../i18n'
import '../../lib/monaco'
import styles from './CodeEditor.module.css'

interface CodeEditorProps {
  value: string
  path: string
  onChange: (value: string) => void
  onRun: () => void
}

export function CodeEditor({ value, path, onChange, onRun }: CodeEditorProps) {
  const { t } = useI18n()
  const runRef = useRef(onRun)
  runRef.current = onRun

  const handleMount: OnMount = (editor, monaco) => {
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => runRef.current())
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
        loading={<div className={styles.loading}>{t.exercise.editorLoading}</div>}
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
          ariaLabel: t.exercise.editorAria,
        }}
      />
    </div>
  )
}
