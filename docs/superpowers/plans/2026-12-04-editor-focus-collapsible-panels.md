# Editor Focus and Collapsible Panels Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the editor take the available space with a focus mode and collapsible statement/results panels.

**Architecture:** Add a persisted results-panel hook and a transient focus state in `ExerciseWorkspace`. `StatementPanel` renders a compact bar when closed. `EditorToolbar` exposes focus and results toggles. The runner notifies the workspace when a run starts so results open automatically.

**Tech Stack:** React 19, TanStack Router, TypeScript, CSS Modules, Vite.

**Spec:** `docs/superpowers/specs/2026-12-04-editor-focus-collapsible-panels-design.md`

## Global Constraints

- English-only UI, comments, and typed i18n keys.
- No new dependencies.
- Keep CSS component-scoped; reuse `Button`, `LevelBadge`, and existing tokens.
- Preserve challenge mode, solved reveal, reset, solution, and Ctrl/Cmd + Enter.
- There is no component-test harness; verification is typecheck, existing tests, production build, and the manual checklist in Task 6.

## Review Focus

- Ctrl/Cmd + Enter must open results the same way the toolbar Run button does.
- Challenge mode must keep hiding details and the solution after the layout changes.
- Closing results must not break the mobile single-column layout.
- Focus mode must restore the previous statement state on exit.
- A blocked or unavailable localStorage must not crash the workspace.

---

### Task 1: Results panel visibility hook

**Files:**
- Create: `apps/web/src/hooks/use-results-panel.ts`

**Interfaces:**
- Produces: `useResultsPanel(): { isOpen: boolean; open: () => void; close: () => void; toggle: () => void }`
- Storage key: `ts-dojo:results-open`, values `'1'` / `'0'`; default closed.

- [ ] **Step 1: Implement the hook**

```ts
import { useCallback, useState } from 'react'

const STORAGE_KEY = 'ts-dojo:results-open'

function readInitial(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

function persist(next: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEY, next ? '1' : '0')
  } catch {
    // Persistence is best effort.
  }
}

export function useResultsPanel() {
  const [isOpen, setIsOpen] = useState(readInitial)

  const open = useCallback(() => {
    setIsOpen(true)
    persist(true)
  }, [])

  const close = useCallback(() => {
    setIsOpen(false)
    persist(false)
  }, [])

  const toggle = useCallback(() => {
    setIsOpen((value) => {
      const next = !value
      persist(next)
      return next
    })
  }, [])

  return { isOpen, open, close, toggle }
}
```

- [ ] **Step 2: Run typecheck**

Run: `pnpm typecheck`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add apps/web/src/hooks/use-results-panel.ts
git commit -m "feat: add persisted results panel hook"
```

---

### Task 2: Runner start notification

**Files:**
- Modify: `apps/web/src/hooks/use-exercise-runner.ts`

**Interfaces:**
- Consumes: existing `UseExerciseRunnerArgs`.
- Produces: `UseExerciseRunnerArgs` gains `onRunStart?: () => void`.
- `runTests()` calls `onRunStart` before executing, including when invoked by the global Ctrl/Cmd + Enter listener.

- [ ] **Step 1: Add `onRunStart` with a ref**

Add `onRunStart` to the args interface, keep it in a ref updated on every render, and call `onRunStartRef.current?.()` after the duplicate-run guard in `runTests`. Do not add it to the `runTests` dependency list; the ref keeps the callback current.

- [ ] **Step 2: Run typecheck**

Run: `pnpm typecheck`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add apps/web/src/hooks/use-exercise-runner.ts
git commit -m "feat: notify when an exercise run starts"
```

---

### Task 3: Compact closed statement

**Files:**
- Modify: `apps/web/src/components/StatementPanel/StatementPanel.tsx`
- Modify: `apps/web/src/components/StatementPanel/StatementPanel.module.css`

**Interfaces:**
- Keeps: `StatementPanelProps { exercise: ExerciseDetail; isOpen: boolean; onToggle: () => void }`.
- When `isOpen` is false, renders one compact header row: `LevelBadge`, truncated title, and a `Button` labeled with `t.exercise.showStatement`.
- When `isOpen` is true, keeps the current full header and body.

- [ ] **Step 1: Render the compact closed header**

Use a separate `compactHeader` / `compactLeft` / `compactTitle` class set. Keep the full header markup for the open state. Do not render summary, tags, hints, or body while closed.

- [ ] **Step 2: Add the compact styles**

One row, vertically centered, `padding: 10px 22px`, title with `overflow: hidden; text-overflow: ellipsis; white-space: nowrap`. At `max-width: 640px` use `padding-inline: 16px`.

- [ ] **Step 3: Run typecheck and build**

Run: `pnpm typecheck && pnpm build`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add apps/web/src/components/StatementPanel
git commit -m "feat: collapse the statement to a compact bar"
```

---

### Task 4: Toolbar focus and results toggles

**Files:**
- Modify: `apps/web/src/components/ExerciseWorkspace/EditorToolbar.tsx`
- Modify: `apps/web/src/components/ExerciseWorkspace/EditorToolbar.module.css`
- Modify: `apps/web/src/i18n/en.ts`

**Interfaces:**
- `EditorToolbarProps` gains:
  - `resultsOpen: boolean`
  - `onToggleResults: () => void`
  - `focusMode: boolean`
  - `onToggleFocus: () => void`
- New i18n keys: `exercise.focus`, `exercise.exitFocus`, `results.show`, `results.hide`.

- [ ] **Step 1: Add i18n keys**

In `exercise`: `focus: 'Focus'`, `exitFocus: 'Exit focus'`.
In `results`: `show: 'Show results'`, `hide: 'Hide results'`.

- [ ] **Step 2: Add the buttons**

Place a ghost `Button` for results and a ghost `Button` for focus before the challenge toggle. Results button: `aria-pressed={resultsOpen}`, `aria-label`/`title` from `t.results.show` or `t.results.hide`, visible label `t.results.title`. Focus button: `aria-pressed={focusMode}`, label `focusMode ? t.exercise.exitFocus : t.exercise.focus`, `title` the same text.

- [ ] **Step 3: Keep the toolbar wrapping clean**

No new CSS is required unless the extra buttons cause overflow; the existing `.actions` already wraps. If needed, reduce the gap to 6px on narrow screens.

- [ ] **Step 4: Run typecheck**

Run: `pnpm typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/components/ExerciseWorkspace/EditorToolbar.tsx apps/web/src/components/ExerciseWorkspace/EditorToolbar.module.css apps/web/src/i18n/en.ts
git commit -m "feat: add focus and results toolbar toggles"
```

---

### Task 5: Wire focus and panel state into the workspace

**Files:**
- Modify: `apps/web/src/components/ExerciseWorkspace/ExerciseWorkspace.tsx`
- Modify: `apps/web/src/components/ExerciseWorkspace/ExerciseWorkspace.module.css`

**Interfaces:**
- Consumes: `useResultsPanel`, `onRunStart` from `useExerciseRunner`, and the new `EditorToolbar` props.
- Produces: focus mode hides `ExerciseSidebar` and `StatementPanel`; results render only when `resultsOpen` is true.

- [ ] **Step 1: Add state**

Add `const [focusMode, setFocusMode] = useState(false)` and `const results = useResultsPanel()`. Pass `onRunStart: results.open` to `useExerciseRunner`.

- [ ] **Step 2: Render conditionally**

Render `ExerciseSidebar` and `StatementPanel` only when `!focusMode`. Render `ResultsPanel` only when `results.isOpen`. Keep the existing `key` and props.

- [ ] **Step 3: Update the workspace classes**

Workspace root: add `styles.focus` when `focusMode`. Grid: add `styles.noResults` when `!results.isOpen`. In the module add:

```css
.workspace.focus {
  grid-template-columns: minmax(0, 1fr);
}

.grid.noResults {
  grid-template-columns: minmax(0, 1fr);
}
```

Place these after the media queries or use the two-class selectors so the responsive rules do not override them.

- [ ] **Step 4: Pass the toolbar props**

Pass `resultsOpen={results.isOpen}`, `onToggleResults={results.toggle}`, `focusMode={focusMode}`, and `onToggleFocus={() => setFocusMode((value) => !value)}`.

- [ ] **Step 5: Run typecheck and tests**

Run: `pnpm typecheck && pnpm test`
Expected: PASS, 49 tests.

- [ ] **Step 6: Commit**

```bash
git add apps/web/src/components/ExerciseWorkspace
git commit -m "feat: add editor focus mode and collapsible results"
```

---

### Task 6: Verify the complete behavior

**Files:**
- No code changes expected.

- [ ] **Step 1: Run the full checks**

Run: `pnpm typecheck && pnpm test && pnpm build`
Expected: typecheck passes, 49 tests pass, build succeeds.

- [ ] **Step 2: Run the manual checklist**

Start `pnpm dev` and open an exercise. Confirm:

- `Focus` hides the sidebar and statement; `Exit focus` restores them and the previous statement state.
- Closing the statement shows only the level badge, title, and `Show statement`.
- `Results` is closed on first load; the editor uses the full width.
- Running tests (button and Ctrl/Cmd + Enter) opens the results panel.
- Reloading preserves the results panel state.
- Challenge mode still hides details/solution and reveals on all-pass.
- At narrow widths the workspace is a single column and the toolbar wraps.

- [ ] **Step 3: Commit any verification fixes**

Only if the manual pass required changes:

```bash
git add -A apps/web
git commit -m "fix: polish editor focus layout"
```
