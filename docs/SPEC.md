# Spec — ts.dojo

## 1. Purpose

Give a learner a single place to practice JavaScript/TypeScript: read a short exercise, write a solution in a real editor, and run the exercise's tests locally. Exercises must be easy to author and ingest by both humans and agents.

## 2. Goals

1. A catalog of exercises persisted in a browser database, seeded from versioned content files.
2. A workspace with statement, editor and test results visible without page reloads.
3. A deterministic test runner that reports pass/fail per case, errors and console output.
4. A single-file exercise format that can be added to the repo or imported at runtime.
5. English UI, English identifiers and English URLs, with an i18n layer ready for more languages.
6. Zero backend: static hosting, no accounts, no external services.

## 3. Non-goals

- Multi-file projects, npm dependencies or imports inside solutions.
- Server-side code execution or anti-cheat.
- Accounts, cloud sync or leaderboards.
- A full test framework (Jest/Vitest) embedded in the browser.
- A language picker in the UI (the infrastructure exists; only English ships).
- Localized exercise content.

## 4. Glossary

- **Exercise**: statement plus starter code, optional solution, hints and test cases.
- **Seed exercise**: exercise shipped as JSON in `exercises/` and upserted into IndexedDB.
- **Imported exercise**: exercise stored only in the current browser (`origin: "local"`).
- **Case**: one assertion of an exercise.
- **Runner**: the code that transpiles, evaluates and checks an exercise.

## 5. Functional requirements

### 5.1 Catalog

- `/` redirects to `/exercises`.
- `/exercises` lists all exercises grouped by level (`beginner`, `intermediate`, `advanced`), ordered by `order` then title.
- The catalog shows total progress (`solved / total`), solved badges, test counts and an `Imported` marker for local exercises.
- Local exercises can be deleted after confirmation; built-in exercises cannot.
- An empty catalog shows guidance to import an exercise.

### 5.2 Exercise workspace

- `/exercises/:exerciseId` loads the exercise from the database; unknown ids render a not-found page.
- Layout: exercise navigation, collapsible statement with hints, editor, results panel.
- Actions: run tests, reset to starter (confirm), reveal reference solution (confirm, disabled when absent).
- `Ctrl/Cmd + Enter` runs the tests from anywhere on the page.
- The editor restores the last draft for that exercise, otherwise the starter.
- Results show status per case, duration, expected/received values when relevant, console output and non-OK states (compile error, timeout, sandbox error).
- Reaching all passing tests marks the exercise as solved. Solved status is sticky.

### 5.3 Ingestion

Two paths produce the same validated `Exercise` object:

1. **Repo content**: a JSON file in `exercises/`. It is parsed, validated, stored with `origin: "repo"` and removed if the file disappears from the seed.
2. **Runtime import**: paste JSON or choose a file (≤ 256 KB) from the catalog dialog. It is validated and upserted with `origin: "local"`; reusing the id replaces the previous local version.

Imported exercises are rejected when the id collides with a built-in one, when required fields are missing, or when the test list is empty.

### 5.4 Persistence

- IndexedDB database `ts-dojo`, version 1, stores `exercises` (key `id`) and `meta`.
- A fingerprint of the seed content is stored in `meta`; when it changes, seed records are upserted and stale seed records are deleted.
- Drafts, solved state and the locale preference live in `localStorage` under `ts-dojo:*` keys so the UI can stay synchronous.
- Deleting a local exercise removes its draft and progress.

### 5.5 i18n

- Every UI string comes from a typed catalog (`src/i18n/en.ts`); no copy is hardcoded in components.
- The provider detects a stored locale, then the browser locale, falling back to English.
- Adding a locale must not require touching components.

### 5.6 Accessibility and responsiveness

- Interactive controls are native buttons/links with visible focus.
- The import dialog is modal, labelled, closes on Escape and focuses its textarea.
- Results use an `aria-live` region; status is conveyed by text, not only color.
- Layout stacks cleanly below 980 px, with the exercise list becoming a horizontal strip.

## 6. Exercise format

```ts
interface Exercise {
  id: string            // /^[a-z0-9][a-z0-9-]*$/, also the URL segment
  title: string
  level: 'beginner' | 'intermediate' | 'advanced'
  tags: string[]
  summary: string
  statement: string     // Markdown
  entry: string         // exported function the runner calls
  starter: string       // TypeScript source
  solution?: string     // optional reference solution
  hints: string[]
  tests: TestCase[]     // at least 1, at most 100
  order?: number
}

interface TestCase {
  name: string
  args?: unknown[]      // cloned JSON arguments
  run?: string          // async body receiving `solve` and the entry name
  expected?: unknown
  throws?: true | string
}
```

`run` and `args` are alternatives; `args` wins when both are present. `throws` switches the case to error-expectation mode, where `expected` is ignored.

## 7. Runner contract

- The solution is transpiled with the TypeScript compiler to ES2022/CommonJS; syntax errors abort the run with line/column diagnostics.
- The transpiled module executes with `exports`, `module` and a captured `console`. No `require`, network, DOM or storage access is provided.
- The runner reads `module.exports[entry]`; it must be a function. `export default` works via `exports.default` only if `entry` is `default`.
- Each case:
  - `args`: the function is called with structured-cloned arguments and may return a promise (awaited).
  - `run`: the provided async body runs with `solve` (the function) and the entry name bound in scope.
  - `throws`: the case passes only if the call throws, and the message includes the expected substring when one is given.
- Results compare with structural equality: primitives via `===` plus `NaN`, arrays by length and items, objects by own enumerable keys (order-insensitive), dates by timestamp, `Map`/`Set` by content, circular structures by shape.
- The whole run is killed after 4 seconds; the current case name is reported.
- `console.log/info/warn/error/debug` output is captured (last 200 lines) and shown separately from failures.

## 8. Quality gates

`pnpm test` must prove:

- runner semantics (pass/fail/throws/compile error/missing export/async/console);
- repository behavior (seed, list, get, import, replace, reject collision, delete);
- every seed exercise's solution passes all cases and its starter fails at least one;
- the documented example exercise is valid and solvable;
- the parser rejects malformed input.

`pnpm typecheck` and `pnpm build` must pass.

## 9. Acceptance criteria

- [ ] A new JSON file in `exercises/` appears in the catalog after reload without touching app code.
- [ ] An imported exercise appears in the catalog, opens, runs and can be deleted.
- [ ] Drafts and solved state survive a reload; solved state shows on the catalog and sidebar.
- [ ] An infinite loop is stopped with a timeout message.
- [ ] A syntax error is reported instead of crashing the page.
- [ ] No UI string bypasses the i18n catalog.
- [ ] The production build works from a static server with SPA fallback.
