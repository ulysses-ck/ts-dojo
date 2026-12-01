# ts.dojo

A tiny browser dojo for practicing JavaScript and TypeScript. Open an exercise, write your solution in a real editor, and run its tests without leaving the page.

![Exercise workspace](docs/screenshot.png)

> Everything runs in the browser: no account, no backend, no network round-trips.

## What it does

- **Real editor**: Monaco with TypeScript syntax highlighting, diagnostics and `Ctrl/Cmd + Enter` to run.
- **Instant feedback**: tests execute inside a disposable Web Worker with a 4 second timeout and console capture.
- **Persistent drafts**: your code, solved state and imported exercises survive reloads.
- **Easy ingestion**: add an exercise as one JSON file, or paste/import it from the UI. Humans and agents use the same format.
- **i18n ready**: every UI string goes through a typed message catalog; only English ships today.

## Stack

| Layer | Choice |
| --- | --- |
| Routing | [TanStack Router](https://tanstack.com/router) (file-based routes) |
| UI | React 19 + Vite |
| Editor | Monaco, bundled locally (no CDN) |
| Test execution | TypeScript transpile + `new Function` inside a Web Worker |
| Database | IndexedDB via [`idb`](https://github.com/jakearchibald/idb) |
| Content | Markdown + JSON, sanitized with `marked` + DOMPurify |
| Tests | Vitest |

## Quick start

Requires Node.js 22+ and pnpm.

```bash
pnpm install
pnpm dev
```

Then open the URL printed by Vite.

```bash
pnpm build      # production build into dist/
pnpm preview    # serve the production build
pnpm test       # unit tests + content validation
pnpm typecheck  # tsc --noEmit
```

## How exercises work

Exercises live in an IndexedDB database. On startup the app seeds the database with the JSON files in [`exercises/`](exercises/), using a content fingerprint so updated files are re-applied. Exercises imported at runtime are stored with `origin: "local"` and stay in that browser.

Adding an exercise is one file:

```bash
# 1. create exercises/my-kata.json
# 2. reload the app (the seed fingerprint changes automatically)
# 3. pnpm test (validates the solution passes and the starter fails)
```

You can also click **Import exercise** on the catalog page, paste the same JSON, and use **Load template** to start from [`examples/exercise.example.json`](examples/exercise.example.json).

The full format is documented in [`docs/AUTHORING.md`](docs/AUTHORING.md).

## Project structure

```text
exercises/            Seed exercises (one JSON file each)
examples/             Importable example exercise
src/
  routes/             TanStack Router file-based routes
  components/         UI components (English names)
  db/                 IndexedDB connection, seeding and repository
  lib/                Runner, sandbox worker, equality, markdown, progress
  i18n/               Typed message catalogs (English now)
docs/                 Spec, decisions and authoring guide
```

## Testing

`pnpm test` covers three things:

1. the runner itself (equality, throws, async cases, compile errors, console capture);
2. the database repository (seeding, import, replacement, deletion) using `fake-indexeddb`;
3. every exercise: its reference solution must pass all tests, its starter must not, and the documented example must stay valid.

## Deployment

`pnpm build` produces a static `dist/`. Serve it from any static host with SPA fallback to `index.html`. No environment variables, server or external service is required.

## Internationalization

All UI copy lives in [`src/i18n/en.ts`](src/i18n/en.ts) behind a typed `Messages` interface. To add Spanish:

1. create `src/i18n/es.ts` satisfying `Messages`;
2. register it in `src/i18n/index.tsx` and widen `Locale`;
3. optionally expose a picker that calls `setLocale("es")`.

Exercise content (statements, hints, test names) is data and stays in the language it was authored in.

## License

MIT
