# codojo

A full-stack TypeScript dojo. Read a short exercise, solve it in a real
editor, and run its tests on a self-hosted execution service. A separate puzzle
section adds deterministic robot programming on a Canvas board.

![Exercise workspace](docs/screenshot.png)

> Local-first: the API binds to `127.0.0.1` and Docker publishes its ports on
> loopback as well. Remote play goes through a Cloudflare Tunnel to the API;
> authoring writes (create, update, delete, clear history) are rejected for
> tunnel traffic, while reads, runs and submissions stay public. There are no
> accounts yet, so anyone with the tunnel URL can run code and add submission
> history.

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
- **Robot puzzles**: a separate catalog of deterministic grid puzzles. The
  program calls actions such as `move()` and sensors such as `wallAhead()`; the
  API validates and replays the sandbox action log to produce the checks, and the
  board animates the trace on Canvas 2D.
- **Estimated metrics**: Sonar-like cognitive complexity plus a static Big O
  estimate for TypeScript, clearly labelled as estimates.
- **Local progress**: drafts, solved flags and the panel choice live in
  `localStorage`; submissions live in PostgreSQL.
- **OpenAPI docs**: the API publishes a live document at `/openapi`.
- **Typed end to end**: shared contracts in `@codojo/shared`, Drizzle-inferred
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
| Shared contracts | `packages/shared` (`@codojo/shared`) |
| Tests | Vitest |

## Project structure

```text
apps/
  web/                React SPA (Vite)
    src/
      routes/         TanStack Router file-based routes
      components/     UI components, including PuzzleBoard (Canvas 2D)
      lib/            API client, progress stores, Markdown, Monaco setup
      i18n/           Typed message catalogs (English now)
  api/                Elysia API
    src/
      routes/         HTTP routes
      db/             Drizzle schema, client, migrations, repository
      runner/         TypeScript transpile, Piston client, orchestration
      harness/        In-sandbox runtime (equality, throws, console capture)
      puzzles/        Puzzle engine, sandbox program, Piston run and replay
      metrics/        Static cognitive-complexity and Big O providers
      services/       Ingestion validation, submission records and guides
    drizzle/          Generated SQL migrations
packages/
  shared/             Types and parsers shared by both apps
exercises/            Seed content, one JSON file per exercise
puzzles/              Seed robot puzzles, one JSON file per puzzle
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

# 5. Create the schema and import the repository exercises and puzzles once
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

Then open the API URL (`http://127.0.0.1:5000` by default).

### Remote play (Vercel + Cloudflare Tunnel)

- The web SPA deploys to Vercel from the repository root using `vercel.json`
  (builds `apps/web/dist` with an SPA fallback). Set `VITE_API_URL` in the
  Vercel project to the public API origin; leave it unset locally to keep the
  Vite same-origin proxy.
- Expose only the loopback API through a named Cloudflare Tunnel whose ingress
  points at `http://127.0.0.1:5000`. Never tunnel PostgreSQL or Piston.
- The API answers CORS preflights and adds `Access-Control-Allow-Origin: *` to
  responses, errors included.
- Through the tunnel, catalog mutations and history clears return `403`; local
  requests keep full authoring access. Learner routes (`GET`, run and submit)
  work remotely.

## Commands

| Command | What it does |
| --- | --- |
| `pnpm dev` | Runs the API and Vite together |
| `pnpm dev:web` / `pnpm dev:api` | Runs one side only |
| `pnpm seed` | Applies migrations and inserts missing seed exercises and puzzles |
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
runner. Neither is a security boundary for hostile code, so only share the API
with people you trust.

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

Robot puzzles reuse the same history. Their submissions store `target_kind =
'puzzle'`, `metrics: null` and `challenge: false`; the trace of a puzzle attempt
is ephemeral and is never stored.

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
| `GET` | `/api/puzzles` | Puzzle catalog (no worlds, solutions or programs) |
| `GET` | `/api/puzzle-guide` | Markdown guide for authoring puzzle JSON |
| `GET` | `/api/puzzles/:id` | Puzzle workspace payload (statement, starter, world, solution) |
| `POST` | `/api/puzzles` | Validates by execution, then stores with `origin: "custom"` |
| `PUT` | `/api/puzzles/:id` | Re-validates and updates a custom puzzle; seed rows are protected |
| `DELETE` | `/api/puzzles/:id` | Deletes a custom puzzle and its submissions |
| `POST` | `/api/puzzles/:id/run` | Runs a program and returns checks plus an ephemeral trace |
| `POST` | `/api/puzzles/:id/submissions` | Executes and stores an immutable puzzle submission |
| `GET` | `/api/puzzles/:id/submissions` | Puzzle history, newest first; `limit`/`offset` |
| `DELETE` | `/api/puzzles/:id/submissions` | Clears one puzzle's history; idempotent |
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

## Robot puzzles

Puzzles are deterministic, turn-based grid worlds, separate from exercises. A
solution is one `export function main()` that calls the puzzle's allowed actions
(`move`, `turnLeft`, `turnRight`, `collect`, `wait`) and sensors (`wallAhead`,
`objectHere`, `atGoal`, `position`, `direction`, `stepsLeft`). Every action
consumes a step; sensors are free. The server runs the program on Piston, accepts
only an action log from the sandbox, and replays that log with the shared engine
to produce the authoritative checks and trace.

- **Checks** cover reaching the goal, collecting required objects, optionally
  avoiding collisions (`failOnCollision`), finishing within the step limit and,
  on a runtime error, completing the program. All checks must pass for the
  puzzle to count as solved.
- **Run** never writes. **Submit** stores failed and passing attempts in the same
  PostgreSQL history as exercises (`target_kind = 'puzzle'`, `metrics: null`,
  `challenge: false`). The trace is ephemeral: it is returned for the attempt just
  made and is never stored.
- **Replay** uses a native Canvas 2D board with play/pause, restart, skip to end
  and `1x`/`2x`/`4x` speeds. It respects reduced motion, has a text alternative
  and keeps the board visible above Results/History.
- **Progress** (drafts and solved flags) lives in a separate
  `ts-dojo:puzzle-progress:v1` local store.
- **No new dependencies**: no game engine, physics, editor or network features.

Seed puzzles live in [`puzzles/`](puzzles/); `pnpm seed` validates every reference
solution and starter before inserting missing rows, and never overwrites existing
ones. Author custom puzzles with the same JSON through `POST /api/puzzles` and
`PUT /api/puzzles/:id`; there is no visual editor or import dialog in V1. The
canonical guide is
[`docs/AGENT-PUZZLE-GUIDE.md`](docs/AGENT-PUZZLE-GUIDE.md), also served at
`GET /api/puzzle-guide`.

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
   line diff helper;
6. the puzzle parser, engine and replay (actions, sensors, step limit, collision
   rule, trace frames and check order), every seed puzzle's reference and
   starter, the puzzle HTTP routes and the docs/guide test;
7. CORS headers on normal and error responses, plus the tunnel admin guard that
   blocks authoring writes from remote requests while allowing learner routes.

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
