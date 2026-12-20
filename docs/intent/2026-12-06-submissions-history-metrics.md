# Intent — Submissions history and metrics

Status: confirmed
Date: 2026-12-06
Source: interview with the project owner

## Outcome

Keep **Run tests** ephemeral, and add **Submit solution** as the only action that
persists a submission in PostgreSQL. A submission stores the code, per-case
pass/fail detail, duration and language, whether it passed or failed. The
exercise is marked solved only when every case passes.

The workspace gets a **History** panel per exercise: a chronological list of
submissions with status, duration and metrics, a code/diff view between
submissions, restore-to-editor, and **Clear history**.

## User

The single local learner using ts.dojo.

## Why now

The app currently keeps only the latest draft in the browser and discards every
run. The learner cannot see how a solution evolved, how long attempts took, or
whether a later version is simpler or more complex.

## Success

- A failed submission is persisted and visible in history.
- A passing submission marks the exercise solved and is visible in history.
- History shows code, case results, duration, language and metrics.
- Two submissions can be compared and one can be restored to the editor.
- Clear history removes the history for that exercise.
- The metrics service and UI are language-agnostic; TypeScript is the first
  provider.

## Metrics

- **Cognitive complexity:** standard Sonar-like metric (nesting, flow breaks,
  recursion), shown as a number plus a low/medium/high label.
- **Big O time and space:** static estimate from loops, recursion and data
  structures, explicitly labelled as estimated.
- **Duration:** measured wall-clock time of the submission run.
- TypeScript first; the provider contract is per language.

## Constraints

- Local single-user app; PostgreSQL is authoritative; API stays local.
- English UI; all copy through the i18n catalog.
- No authentication, multi-user, cloud sync or leaderboards.
- No empirical Big O measurement (no input generation or curve fitting).
- No metrics for puzzles in this version.
- Keep all submissions; no cap. Provide Clear history.
- The submission model is generic and is reused by robot puzzles later.

## Out of scope

- Saving every Run tests execution.
- An "attempted" catalog state; failed submissions do not change the badge.
- A global analytics dashboard across exercises.
- Complexity metrics for puzzle submissions.
- Automatic empirical complexity measurement.
- Multi-user ownership of submissions.

## Decisions deferred to the plan

- Whether Submit reuses the last Run result via a server-side run token or always
  re-executes.
- Exact schema, endpoint names and metric thresholds.
- Whether restoring a submission creates a draft or immediately replaces the
  editor content.
