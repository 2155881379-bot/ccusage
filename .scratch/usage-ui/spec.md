# Build Spec: Usage UI — interactive local usage explorer

**Status:** ready-for-agent (local copy; publish to GitHub issue tracker after `gh auth login`)
**Source:** approved variant D ("Combined") from `apps/usage-ui-prototype`; all design decisions were settled during grilling.

## Problem Statement

ccusage answers questions about local Usage with static CLI Reports: every new question — a different date range, one Agent instead of all, a weekly rather than daily cut — needs another invocation and another wall of terminal output. The people who already use ccusage want to explore their own history interactively: spot a Cost spike, see which Agent or Model drove it, compare one Agent against the whole picture, then open the Sessions behind a number. The data is local and private, so this exploration must happen against local files without uploading anything.

A prototype established the shape of that experience (variant D). This spec turns the prototype into a production app.

## Solution

Build a standalone usage UI next to the existing npm package: a Svelte + Vite front end served by a small local Node server. On load (and on Refresh), the server runs the ccusage CLI once and keeps the resulting Report sections in memory. The browser derives every View and filter from that one payload, so switching range, Agent, or View is instant and never re-reads logs.

The screen follows variant D: a persistent filter rail (range presets and Agents), a KPI strip, a cost-per-day area chart, cost-by-agent bars, a Top models table, and a dense period table that switches between Daily, Weekly, Monthly, and Sessions. Charts follow the **overview plus filtered context** rule: the all-Agents series stays visible as a muted dashed line while a selected Agent is drawn on top in its own color, and every KPI pairs the filtered value with the all-Agents number.

Cost is the only measure (no token-mode toggle). All ~20 supported Agents work automatically because the Agent list is derived from the data, not hard-coded.

## User Stories

1. As a ccusage user, I want to open one local screen and see my Usage without running a command for every question, so that exploring my history feels continuous.
2. As a ccusage user, I want the UI to read my local logs directly through ccusage, so that none of my Usage data leaves my machine.
3. As a ccusage user, I want a default 30-day range, so that the first screen is immediately useful without configuration.
4. As a ccusage user, I want 7-day, 30-day, 90-day, and all-time presets, so that I can zoom between recent behavior and long-term history.
5. As a ccusage user, I want the date window stated plainly at the top, so that I always know which days a number covers.
6. As a ccusage user, I want a list of every Agent that has Usage in the current range, so that I can compare the tools I actually use.
7. As a ccusage user, I want to select one Agent and have the KPIs, chart, models, and table all focus on it, so that I can isolate its Cost.
8. As a ccusage user, I want the all-Agents series to stay visible behind a selected Agent, so that I can judge whether the Agent is above or below my overall spending.
9. As a ccusage user, I want each KPI to show the filtered value and its all-Agents comparison, so that a single Agent's numbers have context.
10. As a ccusage user, I want a cost-per-day chart, so that spikes and trends are obvious before I read any table.
11. As a ccusage user, I want the chart to plot every calendar day in the window, including zero-usage days, so that gaps read as gaps rather than compressed time.
12. As a ccusage user, I want cost-by-Agent bars, so that I can see which Agent dominates spending at a glance.
13. As a ccusage user, I want to click an Agent bar to filter, so that the chart is also a control.
14. As a ccusage user, I want a Top models table for the current selection, so that I can see which Models drive Cost.
15. As a ccusage user, I want unpriced Models marked, so that a zero Cost is not mistaken for free Usage.
16. As a ccusage user, I want a dense Daily table for the visible window, so that I can scan day-by-day numbers.
17. As a ccusage user, I want Weekly and Monthly tables, so that I can step back without re-running the CLI.
18. As a ccusage user, I want the chart to stay daily while the table changes, so that switching table granularity never loses the overview.
19. As a ccusage user, I want Weekly and Monthly tables limited to rows that overlap the visible window, so that the table and the chart describe the same period.
20. As a ccusage user, I want to click a table row and see its Model breakdown inline, so that I can explain a number without leaving the table.
21. As a ccusage user, I want a Sessions View listing recent Sessions, so that I can find the expensive or long-running conversations.
22. As a ccusage user, I want the Sessions list sorted by last activity, so that the most recent work is first.
23. As a ccusage user, I want to open a Session's Model breakdown in a right-side drawer, so that the list stays in place while I compare Sessions.
24. As a ccusage user, I want my range, Agent, and View in the URL, so that reloading or sharing the page restores exactly what I was looking at.
25. As a ccusage user, I want browser back and forward to move between filter states, so that exploration feels native.
26. As a ccusage user, I want a Refresh control that re-reads logs without losing my filters, so that I can pick up new Usage during a work session.
27. As a ccusage user, I want a clear loading state and a clear error state, so that I know whether ccusage is still reading or failed.
28. As a ccusage user, I want the error state to tell me how to point the app at a ccusage binary, so that a missing CLI is fixable without reading source.
29. As a ccusage user, I want the app to work on a normal laptop window and a narrow window, so that the rail and tables remain usable.
30. As a ccusage user, I want no Usage data written to disk or sent anywhere, so that the tool stays private by construction.

## Implementation Decisions

### Repo shape and stack

- A new standalone, private workspace app under `apps/`, named `usage-ui`, alongside the published CLI package. It is not part of the npm package's runtime and ships no Rust changes.
- Svelte 5 (runes) + Vite + TypeScript. Reuse the dependency versions already pinned in the workspace catalog for Svelte and Vite rather than introducing a second set.
- No chart library: the prototype's inline SVG area chart and horizontal bars are enough and keep the dependency surface small.
- No state library, no router. A small reactive store holds the loaded payload plus URL-derived filter state.

### Data contract

- The server runs the installed ccusage CLI exactly once per load with the prototype's invocation (this invocation is the data contract, not a prototype detail):

  ```
  ccusage daily --sections daily,weekly,monthly,session --by-agent --json --offline
  ```

  It reads `daily`, `weekly`, `monthly`, `session`, and `totals` from stdout. `--offline` guarantees no network pricing lookup.
- Binary discovery order: `CCUSAGE_BIN`, then a release build, then a debug build, then `ccusage` on `PATH`. The first path that exists wins. When packaged later as `ccusage ui`, the same discovery continues to work.
- Runs with a 120-second timeout; a non-zero exit, timeout, or unparseable stdout becomes an error containing the tail of stderr and the command that was attempted.
- The parsed payload is cached in memory. `GET /api/usage` serves the cache; `GET /api/usage?refresh=1` re-runs the CLI. Concurrent requests share one in-flight run. Nothing is written to disk.
- The server binds to `127.0.0.1` only, defaults to port 4317, and serves both the API and the built front end. In development, Vite serves the front end and proxies the API.
- No date or Agent filtering happens in the CLI. The full Report is fetched once; the browser derives every window locally. This is what makes filter changes instant.

### Range semantics

- The newest day present in `daily` is the anchor day. `30` means the 30 calendar days ending on the anchor day, inclusive; `7` and `90` work the same way. `all` starts at the oldest day present.
- The daily chart plots every calendar day in the window, filling zero for days with no Usage. The daily table lists only days that have Usage.
- A Weekly or Monthly row belongs to the window when its bucket overlaps the window (bucket end on or after window start and bucket start on or before window end).
- A Session belongs to the window when its last-activity date falls inside the window. Sessions without a last-activity timestamp appear only in `all`.
- The anchor is the data's newest day, not the wall-clock day, so a stale local history still shows something useful.

### Filter state

- State is `range` (`7` | `30` | `90` | `all`, default `30`), `agent` (`all` or an Agent id, default `all`), and `view` (`daily` | `weekly` | `monthly` | `sessions`, default `daily`).
- State lives in the URL query string and is the single source of truth. Invalid values fall back to defaults. Every change uses `replaceState`; back and forward restore earlier states.
- The rank of Agents in the rail is by Cost within the current window, descending, with Tokens as the tie-breaker. The rail shows each Agent's label, Cost, and share bar.
- If the URL selects an Agent with no Usage in the window, keep it selected and show an explicit "no Usage in this range" state with zeroed KPIs, a still-visible all-Agents context chart, and a clear way back to All agents.
- Changing range, Agent, or View clears the selected table row or open Session drawer.

### Layout and presentation

- Two regions: a persistent left rail (range presets, Agent list, filtered total) and a main column (header, KPI strip, chart panel, bars and Top models side by side, table, detail). The rail stays fixed while the main column scrolls.
- Header states the selected Agent, the window label with its date span, the number of days, table rows, and Agents. View tabs and Refresh sit in the header.
- KPI strip: Cost, Tokens, Sessions, Avg / day. With All agents selected, each is a single value with a short qualifier. With one Agent selected, each shows the filtered value and the all-Agents comparison (percentage share for Cost, "of …" for Tokens and Sessions, all-Agents average for Avg / day).
- Chart rule: when All agents is selected, one solid series. When an Agent is selected, a muted dashed all-Agents line sits behind the Agent's solid line in the Agent's color. The legend names both. The chart Y axis uses the larger of the two maxima.
- Cost-by-Agent bars always show every Agent in the window; the selected Agent is highlighted; clicking a bar selects that Agent.
- Top models shows the six highest-Cost Models for the current selection (all Agents or the selected Agent), with Cost and Tokens. Models with `missingPricing` carry an "unpriced" badge.
- Daily/Weekly/Monthly table columns: bucket label, Agent (row Agent count for All, Agent label for one), Cost, Tokens, Top model. Buckets are ascending by date. The Sessions table columns: short Session id, Agent, last activity, Cost, Tokens, sorted by last activity descending, capped at 50 with an explicit "showing 50 of N" note.
- Selecting a Daily/Weekly/Monthly row shows the Model breakdown inline below the table: cost bars plus a token table (input, output, cache read). Selecting a Session row opens a right-side drawer with the same breakdown; the drawer does not push or scroll the list, and closes by its button, Escape, or backdrop click.
- The chart always reports daily Cost, regardless of the table View.
- Money: two decimals below $100, none at or above $100, always USD. Tokens: compact `k`/`M`/`B`. Dates: month and day in the browser's locale. Session ids are shortened with both ends visible.
- Agent labels and colors come from a map of the known Agent ids, with a deterministic hash color and a title-cased fallback for any future Agent, so new CLI Agents appear without a UI change.
- The layout is usable at desktop widths and stacks the rail above the main column on narrow windows; tables scroll horizontally instead of squashing.
- Rail controls and View tabs are buttons with pressed/tab semantics; the chart has a descriptive accessible label; the drawer is a dialog that moves focus in and returns it on close. Color is never the only carrier of an Agent's identity.

### Failure and empty states

- Loading: a labeled skeleton for the shell and KPI strip, not a blank page.
- CLI error: an error panel with the attempted command, the stderr tail, and the `CCUSAGE_BIN` hint; a Retry control.
- Empty window or empty Agent: zeroed KPIs, "no Usage in this range" copy, and working controls to move back to a populated window.
- A failed refresh keeps the previously loaded data on screen and surfaces the error without blanking the app.

## Testing Decisions

Good tests here assert externally visible behavior: given this Report payload and this range/Agent/View, these totals, series, rows, and parameters result; given this HTTP request and CLI outcome, this response results. Tests never assert component internals, CSS, or helper structure. No test spawns the real CLI; fixtures are synthetic.

Two seams, both existing repo patterns:

1. **Pure derivation seam** (the highest seam that still covers the UI's logic). A side-effect-free module takes the parsed Report plus filter state and returns the derived View model: window bounds, daily series with zero-fill, Agent totals, filtered KPI sums and comparisons, weekly/monthly windowed rows, session rows, model totals, and URL state parsing/validation. Tests import this module directly with small synthetic fixtures (multiple Agents, missing days, a week and month straddling the window edge, unpriced Models, a session with `projectPath` and one without) and assert the returned values. Prior art: the repo's Node test suites under `apps/ccusage`, which run with `node --test` over TypeScript files and keep JSON fixtures beside the tests.
2. **HTTP server seam.** The server is constructed through a factory that accepts a CLI runner function. Tests inject a fake runner, listen on an ephemeral `127.0.0.1` port, and assert: success returns the parsed payload; `refresh=1` invokes the runner again while a plain request uses the cache; concurrent requests share one run; a runner failure becomes a 500 with the message. No real subprocess and no real local Usage in tests.

Not tested directly: presentational Svelte components. Their correctness is covered by the derivation seam plus a build, typecheck, lint, and a manual smoke run against the real CLI. The run recipe is extended so the existing Node test task picks up the new app's `*.test.ts` files; no second test runner is added.

## Out of Scope

- Packaging the UI as a `ccusage ui` subcommand. The app is run standalone in this spec; the launcher integration is a later, separate change.
- A token-mode or any measure toggle. Cost only.
- Blocks Reports and the 5-hour billing window.
- Project filtering or project-level Views. `projectPath` is too sparsely recorded across Agents to drive a global filter.
- The calendar heatmap (variant C) and the A/B/C prototype layouts.
- Server-side date filtering through CLI flags; range remains a client-side derivation over one full load.
- Persistence beyond the URL: no database, no settings file, no saved views.
- Hosting, authentication, multi-user access, or any network exposure beyond loopback.
- Exporting images, CSV, or shareable snapshots.
- Timezone selection; the CLI's local-date behavior is used as-is.
- Changes to the Rust CLI, its JSON shape, or its pricing behavior.

## Further Notes

- **Glossary drift to resolve.** `GLOSSARY.md` defines a View as "Overview, Breakdown, or Sessions". The approved design has one screen with four table Views: Daily, Weekly, Monthly, Sessions. "Breakdown" is now an inline/drawer detail, not a screen. The spec uses "View" for those four tabs and never uses "Period" in the UI; the glossary entry should be updated to match (a `/domain-modeling` task, not silently overridden here).
- **Prototype disposition.** The prototype README says to capture it on a `prototype/usage-ui` branch and not merge it. The production app is the replacement; the prototype stays as design reference only.
- **Data volume.** A real local history (about 4 months, 6 Agents) produced a payload under 1 MB with 112 daily rows and 365 Sessions. Holding it in memory and deriving client-side is comfortably within budget; this assumption should be revisited if histories grow by orders of magnitude.
- **Range anchoring.** Anchoring to the newest day in the data (rather than today) is a deliberate improvement over the prototype's last-N-rows slicing: it makes ranges mean calendar days, keeps empty days visible on the chart, and avoids an empty first screen on a machine that has not recorded Usage recently.
- **Privacy.** The server must never write the payload to disk or logs. Error messages may include stderr, which can contain local paths; the UI shows them locally and they are never transmitted.
