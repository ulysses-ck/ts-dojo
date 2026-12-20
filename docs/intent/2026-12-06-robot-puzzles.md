# Intent — Robot puzzles

Status: confirmed
Date: 2026-12-06
Source: interview with the project owner

## Outcome

Add a **separate puzzle section** to ts.dojo. A puzzle is a deterministic,
turn-based grid world with walls, obstacles, collectible objects, a start
position/direction, a goal and a step limit. The learner writes a complete
program with pre-created actions and sensors; the server simulates it and
returns a trace that the browser replays on a Canvas 2D board.

## Content

- Puzzles are JSON files versioned in the repository, seeded into PostgreSQL
  with the same idempotent pattern as exercises.
- Each JSON defines the grid, walls, objects, start, goal, allowed actions and
  sensors, and the step limit.
- Each puzzle includes a reference solution. Seed/import runs it through the
  simulator and rejects a puzzle that is not solvable.
- No visual level editor in this version.
- A canonical agent guide explains how to author and submit puzzles, mirroring
  the exercise guide.

## Learner experience

- Separate puzzle catalog and puzzle workspace, not part of the exercise catalog.
- Monaco editor, Canvas 2D board, Run and Submit actions, progress and history.
- A complete program can use loops, conditionals and functions.
- Actions and sensors are pre-created functions. Examples: move, turn, collect,
  wait, sense wall/obstacle, sense object, sense goal, read position/direction.
- Success is defined by the puzzle JSON: reach the goal, collect required
  objects, avoid obstacles, stay within the step limit.

## Execution and validation

- User code never runs in the browser. The server executes it and simulates the
  world turn by turn.
- The server returns a deterministic trace; the client animates it.
- **Run** is ephemeral; **Submit** persists the submission and its outcome.
- Puzzle submissions use the generic submission history from the submissions
  module. Both successful and failed submissions are stored.
- No complexity metrics for puzzles in this version. Future puzzle types may add
  metrics if they are meaningful or useful to the learner.

## Languages

- TypeScript first.
- The action/sensor contract, puzzle schema and UI are language-agnostic.
- Adding a language later means adding its action bindings and registering its
  runtime, not redesigning the puzzle.

## Constraints

- Local single-user app; PostgreSQL is authoritative; API stays local.
- English UI; all copy through the i18n catalog.
- Canvas 2D native; no Pixi.js/Phaser or other game engine in V1.
- No physics simulation, multi-level campaigns or level editor in V1.
- No authentication, multi-user, cloud sync or leaderboards.

## Out of scope

- A general game engine or continuous/physics worlds.
- A visual level editor.
- Puzzle complexity metrics.
- Multiplayer or shared puzzle content.
- Multiple languages in the first implementation.
- Saving every Run simulation; only Submit is persisted.

## Decisions deferred to the plan

- Exact puzzle JSON schema and action/sensor names.
- Trace format and animation timing.
- How puzzle progress is stored and keyed.
- Whether the puzzle catalog groups by difficulty, topic or both.
