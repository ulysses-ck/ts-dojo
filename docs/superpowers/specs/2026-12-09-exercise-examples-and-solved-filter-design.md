# Exercise examples and solved-exercise catalog filters

**Date:** 2026-12-09
**Status:** approved
**Approach:** structured examples in the exercise contract, rendered as an
Input/Output block; solved exercises are dimmed and can be filtered by status.

## Intent

Generated exercises sometimes include a call in their Markdown example but omit
the result. The exercise contract has no structured example field, so nothing
can validate that both halves exist. At the same time, the exercise catalog only
adds a green border to solved cards and offers no way to hide them.

## Goals

- Require every new exercise to declare 1–10 examples with a non-empty `input`
  and `output`.
- Show those examples in the workspace as a readable Input/Output block.
- Keep legacy rows (no examples stored) working; the block is hidden when empty.
- Make solved cards visually quieter without disabling them.
- Add an All / Unsolved / Solved filter to the exercise catalog.

## Non-goals

- Changing the puzzle contract or the puzzle catalog.
- Parsing old Markdown examples into the new field.
- Disabling navigation to solved exercises.
- A visual exercise editor.

## Contract

```json
"examples": [
  { "input": "triple(4)", "output": "12" }
]
```

- `examples` is an array with 1–10 entries.
- Each entry is an object with exactly the displayed halves: non-empty `input`
  and `output` strings. The input is a call or setup expression; the output is
  the expected result rendered as text.
- The field is part of `Exercise` and `ExerciseDetail`, persisted as a `jsonb`
  column with a `[]` default for legacy rows.
- New payloads without examples are rejected by `parseExercise` and by the API
  request schema.
- Seed files, the import template and the authoring guides use the field and do
  not repeat the same example inside `statement`.

## Frontend

- `StatementPanel` renders an **Examples** section after the Markdown statement
  and before hints.
- Each example is a card with an `Input` cell, an arrow and an `Output` cell.
  Inputs and outputs use monospace text, wrap long values and stack on narrow
  screens.
- Labels come from the i18n catalog. No new dependencies.
- With `examples.length === 0` the section is not rendered.

## Catalog

- Solved cards get a quieter treatment: content fades and desaturates slightly;
  hover and keyboard focus restore it. The card stays a normal link.
- A status filter sits next to the category filter with three options:
  `All`, `Unsolved`, `Solved`, each with a count. It composes with the category
  filter (intersection).
- The empty state distinguishes "no exercises in this category" from "no
  exercises match this filter".
- Scope: exercise catalog only.

## Compatibility

- The database column defaults to `[]`, so existing rows read cleanly.
- Existing custom rows keep their Markdown examples; they can adopt the
  structured field through `PUT`.
- Seed rows already in a local database are not overwritten; a clean seed
  carries the structured examples.

## Verification

- Parser tests cover missing/empty examples, missing halves and valid parsing.
- `filterExercises` tests cover all three statuses and composition.
- Seed tests execute every reference solution and starter as before.
- API detail returns examples; a live custom exercise round-trip proves it.
- `pnpm test`, `pnpm typecheck`, `pnpm build` and `pnpm db:generate` pass.
- Visual checks: examples block, dimmed solved cards, status filter.
