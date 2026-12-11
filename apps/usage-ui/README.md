# usage-ui

Private workspace app: a local web UI for exploring ccusage Usage data.

A small Node server runs the ccusage CLI once, keeps the Report in memory, and serves
both the API and the built Svelte front end on loopback. Nothing leaves the machine.

For day-to-day use (controls, filters, keyboard, data semantics), see [GUIDE.md](GUIDE.md).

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

If `pnpm` is not on your PATH, run the same commands with the pinned version,
for example `npx --yes pnpm@12.9.0 install`.

For development:

```bash
just usage-ui::dev
```

This runs the API on port 4317 and the Vite dev server on 5173 with `/api` proxied.

## Use

Open <http://127.0.0.1:4317>. The UI reads the same local Usage data as the CLI;
nothing leaves the machine.

- **Range** — `7d`, `30d`, `90d`, or `All`. Every window ends on the newest day
  in the daily data, and days with no Usage are zero-filled in the chart.
- **Agents** — all Agents or one Agent. KPIs, the chart, top Models, and the
  tables all follow this filter.
- **Daily / Weekly / Monthly** — switches the period table below the chart.
  Click a row, or focus it and press Enter/Space, to open its Model breakdown.
- **Sessions** — lists Sessions by last activity, newest first, capped at 50
  with a "showing 50 of N" note. Click a row to open the right-side detail
  drawer; close it with ×, Escape, or the backdrop.
- **Refresh** — re-runs the CLI. If it fails, the last loaded data stays visible
  with a non-blocking error.
- **URL state** — the `range`, `agent`, and `view` query parameters hold the
  current selection, so a copied URL reopens the same view.

The first load runs the CLI once and caches the Report in memory; Refresh
re-runs it.

## Environment

- `CCUSAGE_BIN` — path to the ccusage binary. Otherwise the server tries
  `rust/target/release`, `rust/target/debug`, then `ccusage` on `PATH`.
- `PORT` — server port, default `4317`.
- `CLAUDE_PROJECTS_DIR` — directory of Claude Code transcripts the server scans
  for session titles (default `~/.claude/projects`). Read-only; a missing or
  unreadable directory simply means no titles.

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
