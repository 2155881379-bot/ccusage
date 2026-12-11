# usage-ui

Private workspace app: a local web UI for exploring ccusage Usage data.

A small Node server runs the ccusage CLI once, keeps the Report in memory, and serves
both the API and the built Svelte front end on loopback. Nothing leaves the machine.

## Run

From the repo root, once:

```bash
pnpm install
```

Then either:

```bash
just usage-ui::start
```

or:

```bash
pnpm --filter @ccusage/usage-ui build
pnpm --filter @ccusage/usage-ui start
```

Open <http://127.0.0.1:4317>.

For development:

```bash
just usage-ui::dev
```

This runs the API on port 4317 and the Vite dev server on 5173 with `/api` proxied.

## Environment

- `CCUSAGE_BIN` — path to the ccusage binary. Otherwise the server tries
  `rust/target/release`, `rust/target/debug`, then `ccusage` on `PATH`.
- `PORT` — server port, default `4317`.

For example:

```bash
CCUSAGE_BIN=/path/to/ccusage PORT=4318 pnpm --filter @ccusage/usage-ui start
```

The server binds to `127.0.0.1` only. It runs the CLI once at startup and keeps
the Report in memory; Refresh re-runs it with `?refresh=1`.

## API

- `GET /api/usage` — the cached Report payload.
- `GET /api/usage?refresh=1` — re-runs the CLI.
- Failures answer `500` with `{ error, command?, stderrTail? }`.

The payload is the JSON printed by:

```bash
ccusage daily --sections daily,weekly,monthly,session --by-agent --json --offline
```

## Tests

```bash
pnpm --filter @ccusage/usage-ui test
```

Server tests inject a fake CLI runner and never read local Usage data.
