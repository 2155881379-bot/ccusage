# 01: Open the app and see live usage totals

**What to build:**

A new standalone app that starts with one command and shows real Usage from the local ccusage CLI. Opening it loads the full Report once through a local Node server, then paints an app shell: a header, a KPI strip with total Cost, Tokens, Sessions, and average Cost per day across the fetched data, and a Refresh control. Reading happens behind an explicit loading state; if ccusage is missing, times out, exits non-zero, or returns bad JSON, the screen explains what failed, shows the attempted command and stderr tail, names `CCUSAGE_BIN` as the way to point at a binary, and offers Retry.

The server runs the CLI with `daily --sections daily,weekly,monthly,session --by-agent --json --offline`, caches the parsed payload in memory, deduplicates concurrent loads, and re-runs only when asked to refresh. It binds to `127.0.0.1` only, writes no Usage to disk, and serves the built front end as well as the API. Development runs through Vite with the API proxied. A `just` recipe launches it, and a short README says how.

This is the tracer bullet: real data, through the real local server, into a real Svelte screen.

**Blocked by:** none

**Status:** ready-for-agent

- [ ] One documented command starts the app on `127.0.0.1:4317`
- [ ] The server invokes ccusage with the exact section/by-Agent/offline arguments and returns the parsed payload from `GET /api/usage`
- [ ] `GET /api/usage?refresh=1` re-runs the CLI; concurrent requests share one in-flight run; plain requests use the cache
- [ ] A missing binary, timeout, non-zero exit, and invalid JSON each produce an actionable error response and a UI error state with Retry
- [ ] The first screen shows total Cost, Tokens, Sessions, and average Cost per day for the loaded data
- [ ] No Usage data is written to disk, and the server is not reachable from another host
- [ ] Server tests inject a fake CLI runner and cover success, cache, refresh, shared in-flight load, and failure
- [ ] Typecheck, lint, and the Node test task pass
