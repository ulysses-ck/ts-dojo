# AGENTS.md

Guidance for agents (and humans) working in this repository. Keep it short and actionable.

## What this project is

`ts.dojo` is a browser-only TypeScript practice app. Exercises live in IndexedDB, are seeded from `exercises/*.json`, and are solved in a Monaco editor with an in-browser test runner. There is no backend.

Before changing behavior, read:

- [`docs/SPEC.md`](docs/SPEC.md) — functional requirements, exercise schema, runner contract.
- [`docs/DECISIONS.md`](docs/DECISIONS.md) — why the architecture looks like this.
- [`docs/AUTHORING.md`](docs/AUTHORING.md) — how to add exercises.

## Commands

```bash
pnpm install
pnpm dev         # Vite dev server
pnpm test        # Vitest: runner, repository, every seed exercise
pnpm typecheck   # tsc --noEmit
pnpm build       # typecheck + production build
```

Run `pnpm test`, `pnpm typecheck` and `pnpm build` before considering work done. If you change an exercise, `pnpm test` must still prove its solution passes and its starter fails.

## Non-negotiables

- **English only** in code, comments, component names, URLs, UI copy and exercise content. Translation catalogs are the single exception.
- **No hardcoded UI strings.** Every user-visible string goes through `src/i18n` (`useI18n().t`). New copy means a new typed key in `src/i18n/en.ts`; a new language is a sibling catalog.
- **Exercises come from the database.** Components read through `src/db/exercise-repository.ts`; never import `exercises/*.json` directly in a page.
- **Adding an exercise is one file.** `exercises/<id>.json`; no index, registry or config edit. The seed fingerprint updates automatically.
- **No environment details in the repo.** No WSL paths, usernames, machine names, editor settings or secrets in code, docs or commit messages.
- **Keep the sandbox contract.** User code runs in a fresh Web Worker, transpiled with `typescript.transpileModule`, with a 4 s timeout. Do not execute user code on the main thread.
- **`routeTree.gen.ts` is generated** by the TanStack Router plugin. Never hand-edit it; run the dev server or build to regenerate.

## Where things live

| Path | Responsibility |
| --- | --- |
| `src/routes/` | File-based routes: catalog, exercise workspace, root layout |
| `src/components/` | UI components |
| `src/db/` | IndexedDB connection, seed loading, repository |
| `src/lib/` | Runner, sandbox worker, deep equality, markdown, progress, Monaco setup |
| `src/i18n/` | Typed message catalogs and provider |
| `exercises/` | Seed exercises, one JSON per exercise |
| `examples/` | Import template used by the dialog and tests |

## Adding an exercise

1. Copy `examples/exercise.example.json` to `exercises/<id>.json`.
2. Fill `statement` (Markdown), `starter`, `solution`, `entry` and `tests`.
3. Run `pnpm test`. The suite fails if the solution misses a case or the starter already passes.
4. Reload the app; the exercise is upserted because the seed fingerprint changed.

Authoring a test case that needs its own logic? Use `run` (async body with `solve` and the entry name in scope). See `docs/AUTHORING.md` for the pitfalls table.

## Change checklist

- [ ] Behavior matches `docs/SPEC.md`, or the spec/ADR is updated in the same change.
- [ ] UI copy added to the i18n catalog, not inline.
- [ ] New persistence or schema change bumps `DATABASE_VERSION` with an `upgrade` branch.
- [ ] `pnpm test`, `pnpm typecheck`, `pnpm build` pass.
- [ ] No environment-specific details or secrets added.
