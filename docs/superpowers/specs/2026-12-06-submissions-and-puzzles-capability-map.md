# Capability Map: Submissions History & Robot Puzzles

Status: approved
Date: 2026-12-06

## Modules

| Module id | Responsibility | Depends on |
| --- | --- | --- |
| `submissions-history` | Generic submission records for exercises and puzzles; Submit vs Run; per-target history; code/diff/restore; Clear history; duration, cognitive complexity and estimated Big O metrics; language-agnostic metric provider with a TypeScript implementation. | — (builds on the existing exercise runner, editor and PostgreSQL) |
| `robot-puzzles` | Separate puzzle catalog and workspace; JSON puzzle content and seed; deterministic turn-based simulator; action/sensor contract; reference-solution validation; Canvas 2D trace replay; Run/Submit; puzzle progress and history. | `submissions-history` |

Build order: `submissions-history` → `robot-puzzles`.

## Boundary

`submissions-history` owns the generic submission/history contract and the
metrics provider interface. `robot-puzzles` consumes that contract for puzzle
submissions; it does not create a parallel history model.

Both modules reuse the existing server-side runner and Monaco editor. Neither
adds authentication or multi-user ownership.

## Why this split

The two capabilities ship and verify independently: submission history and
metrics can be validated on exercises alone, and puzzles can then reuse the same
persisted history. Building puzzles first would force a second history model and
a migration later.
