# Editor focus and collapsible panels — design

## Intent

The exercise workspace spends too much room on chrome: the sidebar, the
statement header, and the results panel. Give the editor a focus mode and
make the surrounding panels collapsible so the editor can use the available
space without adding drag-resize complexity.

## Goals

- A temporary focus mode that hides the sidebar and statement.
- The statement collapses to a slim one-line bar instead of keeping its
  full header.
- The results panel can be hidden; the editor then takes the full width.
- Running tests always reveals the results.
- The results visibility is remembered across reloads.

## Non-goals

- Draggable resize handles.
- Persisting focus mode.
- Changing challenge mode, run behavior, drafts, or progress storage.

## Approaches considered

1. **Focus mode only.** Minimal, but does not help when the statement is
   closed or the idle results panel is wasting horizontal space.
2. **Focus mode + collapsible statement/results (chosen).** Covers the
   space problem with simple, accessible toggles and localStorage.
3. **Resizable panels.** More control, but more code, keyboard handling,
   responsive edge cases, and persistence. Deferred until the simpler
   layout proves insufficient.

## Decisions

- `Focus` is a toolbar button. While active it hides the sidebar and the
  statement; the results panel keeps its own state. The button becomes
  `Exit focus`.
- Focus mode is session state, not persisted.
- The statement renders a compact bar when closed: level badge, title, and
  `Show statement`. The summary, tags, hints, and body stay hidden.
- The results panel defaults to closed and stores its state under
  `ts-dojo:results-open`. A toolbar `Results` button toggles it.
- Starting a run opens the results panel, including runs started with
  Ctrl/Cmd + Enter.
- When the results panel is closed, the workspace grid becomes a single
  column.

## Constraints

- English-only UI and typed i18n keys.
- No new dependencies.
- CSS Modules and the existing UI primitives.
- Preserve challenge mode, solved reveal, reset, solution, and shortcuts.

## Verification

- `pnpm typecheck`, `pnpm test`, `pnpm build`.
- Manual checklist: focus enter/exit, compact statement, results toggle,
  auto-open on run, reload persistence, mobile width.
