# ts.dojo

A local, full-stack TypeScript dojo. Read a short exercise, solve it in a real
editor, and run its tests on a self-hosted execution service.

![Exercise workspace](docs/screenshot.png)

> Local only: one user, no accounts, no cloud. The API binds to `127.0.0.1` and
> Docker publishes its ports on loopback as well. Do not expose this stack to a
> network you do not control.

## What it does

- **Real editor**: Monaco with TypeScript syntax highlighting, diagnostics and
  `Ctrl/Cmd + Enter` to run.
- **Server-side tests**: submissions are transpiled by the API and executed on
  [Piston](https://github.com/engineer-man/piston). Tests never reach the browser.
- **PostgreSQL catalog**: exercises are stored in PostgreSQL and exposed through
  an [Elysia](https://elysiajs.com) API. Repository JSON files seed the database
  once; after that the database is authoritative.
- **Validated ingestion**: an exercise is stored only after its reference
  solution passes every case and its starter fails at least one.
- **Submission history**: **Run tests** never saves; **Submit solution** stores
  the code, per-case result, duration and metrics. Browse, diff, restore and
  clear each exercise's history.
- **Estimated metrics**: Sonar-like cognitive complexity plus a static Big O
  estimate for TypeScript, clearly labelled as estimates.
- **Local progress**: drafts, solved flags and the panel choice live in
  `localStorage`; submissions live in PostgreSQL.
- **OpenAPI docs**: the API publishes a live document at `/openapi`.
- **Typed end to end**: shared contracts in `@ts-dojo/shared`, Drizzle-inferred
  table types, and Elysia request schemas that generate OpenAPI.
- **English only**: every UI string goes through a typed message catalog.

## Stack

| Layer | Choice |
| --- | --- |
| Web | React 19 + Vite + [TanStack Router](https://tanstack.com/router) |
| Editor | Monaco, bundled locally (no CDN) |
| API | Elysia on Node (`@elysiajs/node`) |
| API docs | `@elysiajs/openapi` |
| Database | PostgreSQL 17 via Drizzle ORM |
| Execution | Piston, Node 20.11.1 runtime |
| Shared contracts | `packages/shared` (`@ts-dojo/shared`) |
| Tests | Vitest |

## Project structure

```text
apps/
  web/                React SPA (Vite)
    src/
      routes/         TanStack Router file-based routes
      components/     UI components
      lib/            API client, progress, Markdown, Monaco setup
      i18n/           Typed message catalogs (English now)
  api/                Elysia API
    src/
      routes/         HTTP routes
      db/             Drizzle schema, client, migrations, repository
      runner/         TypeScript transpile, Piston client, orchestration
      harness/        In-sandbox runtime (equality, throws, console capture)
      metrics/        Static cognitive-complexity and Big O providers
      services/       Ingestion validation and submission records
    drizzle/          Generated SQL migrations
packages/
  shared/             Types and the exercise parser shared by both apps
exercises/            Seed content, one JSON file per exercise
examples/             Importable example exercise
docs/                 Spec, decisions and authoring guide
docker-compose.yml    PostgreSQL + Piston
```

## Requirements

- Node.js 22+ and pnpm 11+
- Docker with cgroup v2 (Piston refuses to run without it)
- About 1 GB of free memory for the Piston container

Check cgroup v2 before starting:

```bash
docker info --format '{{.CgroupVersion}}'   # must print 2
```

## Quick start

```bash
# 1. Local configuration
cp .env.example .env

# 2. Dependencies
pnpm install

# 3. PostgreSQL + Piston
docker compose up -d

# 4. Install the Node runtime in Piston (one time; it persists in a volume)
curl -fsS -X POST http://127.0.0.1:2000/api/v2/packages \
  -H 'content-type: application/json' \
  -d '{"language":"node","version":"20.11.1"}'

# 5. Create the schema and import the repository exercises once
pnpm seed

# 6. API + web dev servers
pnpm dev
```

Open the Vite URL (normally `http://localhost:5173`). Vite proxies `/api` and
`/openapi` to the API port from `.env`.

If you change `PISTON_PORT`, use that port in the `curl` command above. Keep
`PISTON_RUN_TIMEOUT` greater than or equal to `RUN_TIMEOUT_MS`; Piston rejects a
run whose timeout exceeds its configured limit.

### Production build

```bash
pnpm build   # builds apps/web/dist
pnpm start   # API serves the SPA with an index.html fallback
```

Then open the API URL (`http://127.0.0.1:3001` by default).

## Commands

| Command | What it does |
| --- | --- |
| `pnpm dev` | Runs the API and Vite together |
| `pnpm dev:web` / `pnpm dev:api` | Runs one side only |
| `pnpm seed` | Applies migrations and inserts missing seed exercises |
| `pnpm db:generate` | Generates a SQL migration after a schema change |
| `pnpm db:migrate` | Applies pending migrations without seeding |
| `pnpm build` | Type-checks and builds the SPA |
| `pnpm start` | Starts the API and serves the built SPA |
| `pnpm test` | Harness and parser tests |
| `pnpm typecheck` | Type-checks all workspace packages |

## How a submission runs

1. The browser sends `{ code }` to `POST /api/exercises/:id/run`.
2. The API loads the exercise and its tests from PostgreSQL.
3. `typescript.transpileModule` compiles the submission to CommonJS.
4. The API wraps the compiled module and a small harness in one file. The
   harness runs each case, compares results structurally, captures `console`,
   and prints a marker followed by a JSON result.
5. Piston executes that file in its Node runtime.
6. The API parses the marker, sanitizes the payload, and returns one result per
   case. The tests themselves are never sent to the client.

Piston provides isolation and resource limits; the harness provides the exercise
runner. Neither is a security boundary for hostile code, which is why the stack
is local-only.

**Run tests** stops after step 6. **Submit solution** performs the same work and
then persists an immutable submission through
`POST /api/exercises/:id/submissions`, including failed attempts. Only Submit
writes history.

## Submission history and metrics

History is server-side and immutable. Each Submit stores the submitted code,
per-case results, status, measured duration, language and metrics; Run never
writes. The workspace panel lists submissions newest first, 50 at a time, and
lets you open a detail, diff it against an older submission, restore its code to
the editor and clear the history. Clearing history does not touch the draft or
solved state.

Metrics are best effort and TypeScript-only for now. The provider reports a
Sonar-like cognitive complexity and a static estimated Big O; the UI labels the
Big O as **Estimated** and shows the measured duration separately. A language
without a provider stores `metrics: null`. Failed Challenge submissions are
redacted before storage, so history cannot reveal hidden tests.

## API

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | PostgreSQL and Piston reachability |
| `GET` | `/api/exercises` | Catalog (no tests, no statements) |
| `GET` | `/api/exercises/:id` | Workspace payload (statement, starter, hints, solution) |
| `POST` | `/api/exercises` | Validates by execution, then stores with `origin: "custom"` |
| `POST` | `/api/exercises/bulk` | Imports 1–100 exercises with per-item partial success |
| `GET` | `/api/exercise-guide` | Markdown guide for authoring exercise JSON |
| `PUT` | `/api/exercises/:id` | Re-validates and updates a custom exercise; an omitted `category` is preserved |
| `DELETE` | `/api/exercises/:id` | Deletes a custom exercise; seed rows are protected |
| `POST` | `/api/exercises/:id/run` | Runs a submission against the stored tests |
| `POST` | `/api/exercises/:id/submissions` | Executes and stores an immutable submission |
| `GET` | `/api/exercises/:id/submissions` | Submission history, newest first; `limit`/`offset` |
| `DELETE` | `/api/exercises/:id/submissions` | Clears one exercise's history; idempotent |
| `GET` | `/api/submissions/:id` | One submission with code, cases and metrics |

Interactive documentation is at `/openapi`; the raw OpenAPI document is at
`/openapi/json`.

## Exercise content

Seed files live in [`exercises/`](exercises/). `pnpm seed` inserts any exercise
whose id is missing and never overwrites an existing row: once imported, the
database is the source of truth.

Every exercise has one primary category (`control-flow`, `data-structures`,
`strings`, `functions`, `algorithms`, `math`, `async` or `parsing`) plus optional
free-form tags. The catalog can filter by category.

To add or replace content afterwards, use the **Add exercise** dialog in the web
app: the **Individual** tab sends one exercise, and the **Bulk** tab sends an
array or `{ "exercises": [...] }` in chunks of 10. The same operations are
available through `POST /api/exercises` and `POST /api/exercises/bulk`. Custom
exercises can be edited with `PUT` and deleted with `DELETE`. The canonical guide
for agents is [`docs/AGENT-EXERCISE-GUIDE.md`](docs/AGENT-EXERCISE-GUIDE.md), also
served at `GET /api/exercise-guide`.

The full format, test-case semantics and ingestion rules are in
[`docs/AUTHORING.md`](docs/AUTHORING.md).

## Tests

`pnpm test` covers:

1. the shared parser (normalization and validation of exercise JSON);
2. the in-sandbox harness (structural equality, `throws`, async cases, console
   capture, compile errors);
3. every seed file and the documented example: the reference solution passes all
   cases and the starter fails at least one;
4. submission status mapping, Challenge redaction, best-effort metrics and the
   submission HTTP routes with mocked repositories and runner;
5. the TypeScript cognitive-complexity and estimated Big O fixtures, plus the
   line diff helper.

The database and Piston integration are exercised by the manual flow above.

## Internationalization

All UI copy lives in `apps/web/src/i18n/en.ts` behind a typed `Messages`
interface. To add Spanish:

1. create `apps/web/src/i18n/es.ts` satisfying `Messages`;
2. register it in `apps/web/src/i18n/index.tsx` and widen `Locale`;
3. optionally expose a picker that calls `setLocale('es')`.

Exercise content (statements, hints, test names) is data and stays in the
language it was authored in.

## License

MIT
