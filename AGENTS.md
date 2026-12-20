# AGENTS.md

Guidance for agents (and humans) working in this repository. Keep it short and
actionable.

## What this project is

`codojo` is a full-stack TypeScript practice app:

- `apps/web` — React 19 + Vite + TanStack Router SPA, Monaco editor.
- `apps/api` — Elysia on Node, Drizzle ORM, PostgreSQL, Piston runner.
- `packages/shared` — domain types and the exercise parser used by both sides.

Exercises live in PostgreSQL. The JSON files in `exercises/` seed the database
once; after that the database is authoritative. Submitted code runs on a
self-hosted Piston instance, never in the browser.

Before changing behavior, read:

- [`docs/SPEC.md`](docs/SPEC.md) — functional requirements, data model, runner
  contract.
- [`docs/DECISIONS.md`](docs/DECISIONS.md) — why the architecture looks like this.
- [`docs/AUTHORING.md`](docs/AUTHORING.md) — how to add exercises.

## Commands

```bash
pnpm install
docker compose up -d      # PostgreSQL + Piston
pnpm seed                 # migrations + seed exercises
pnpm dev                  # API + Vite
pnpm test                 # parser and harness tests
pnpm typecheck            # all workspace packages
pnpm build                # typecheck + web production build
pnpm db:generate          # generate a migration after schema changes
```

Run `pnpm test`, `pnpm typecheck` and `pnpm build` before considering work done.
If you change an exercise, `pnpm test` must still prove its solution passes and
its starter fails.

## Non-negotiables

- **English only** in code, comments, component names, URLs, UI copy and exercise
  content. Translation catalogs are the single exception.
- **No hardcoded UI strings.** Every user-visible string goes through
  `apps/web/src/i18n` (`useI18n().t`). New copy means a new typed key in
  `apps/web/src/i18n/en.ts`; a new language is a sibling catalog.
- **Database is the source of truth.** Routes and services read exercises through
  `apps/api/src/db/exercises.ts`; do not import `exercises/*.json` at runtime.
  The seed inserts missing ids only and never overwrites rows.
- **Tests stay on the server.** Never return `tests` to the browser, and never
  accept tests with a submission. The run endpoint loads them from PostgreSQL.
- **Validate content by execution.** `POST`/`PUT /api/exercises` must keep the
  gate: reference solution passes every case, starter fails at least one.
- **No user code in the web app.** Submissions are transpiled and executed by the
  API on Piston. The browser only sends source text.
- **Dependencies do not cross the apps.** `apps/web` must not import API or Node
  modules; `apps/api` must not import web modules. Share contracts through
  `@codojo/shared` only.
- **No environment details in the repo.** No machine paths, usernames, hostnames,
  editor settings or secrets in code, docs or commit messages. Use `.env`.
- **`routeTree.gen.ts` is generated** by the TanStack Router plugin. Never
  hand-edit it; run the dev server or build to regenerate it.
- **Local by default; remote through a tunnel.** The API and Docker ports bind
  to `127.0.0.1`. The web build may reach the API through `VITE_API_URL` and a
  Cloudflare Tunnel. Authoring writes stay local-only: extend
  `PUBLIC_WRITE_PATHS` in `apps/api/src/tunnel-guard.ts` only for new
  learner-facing write routes.

## Where things live

| Path | Responsibility |
| --- | --- |
| `apps/web/src/routes/` | File-based routes: catalog, workspace, root layout |
| `apps/web/src/components/` | UI components |
| `apps/web/src/lib/` | API client, progress storage, Markdown, Monaco setup |
| `apps/web/src/i18n/` | Typed message catalogs and provider |
| `apps/api/src/routes/` | Elysia routes and OpenAPI metadata |
| `apps/api/src/db/` | Drizzle schema, client, migrations, repository |
| `apps/api/src/runner/` | Transpile, Piston client, run orchestration |
| `apps/api/src/harness/` | Code that executes inside the sandbox |
| `apps/api/src/services/` | Ingestion validation |
| `packages/shared/src/` | Types and parser shared by both apps |
| `exercises/` | Seed content, one JSON per exercise |
| `examples/` | Import template used by the dialog and tests |

## Adding an exercise

1. Copy `examples/exercise.example.json` to `exercises/<id>.json`.
2. Fill `statement` (Markdown), `starter`, `solution`, `entry` and `tests`.
3. Run `pnpm test`. The suite fails if the solution misses a case or the starter
   already passes.
4. Run `pnpm seed`. Missing ids are inserted; existing rows are left untouched.
5. To replace an existing seed row, either use the API with a custom exercise or
   reset the local volumes and seed again.

Authoring a test case that needs its own logic? Use `run` (async body with `solve`
and the entry name in scope). See `docs/AUTHORING.md` for the pitfalls table.

## Change checklist

- [ ] Behavior matches `docs/SPEC.md`, or the spec/ADR is updated in the same change.
- [ ] UI copy added to the i18n catalog, not inline.
- [ ] Database changes include a generated migration in `apps/api/drizzle/`.
- [ ] Exercise requests still go through the ingestion gate.
- [ ] Tests are never exposed in a response.
- [ ] `pnpm test`, `pnpm typecheck`, `pnpm build`, `pnpm seed` pass.
- [ ] No environment-specific details or secrets added.
