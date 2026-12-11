# usage UI prototype (throwaway)

**PROTOTYPE.** This folder answers one question: **what should the usage UI look like?**
It is not production code and should be captured on a `prototype/usage-ui` branch, not merged into main.

It renders four variants on one page, switchable from the floating bottom bar or `?variant=A|B|C|D`:

- **A · Command Center** — KPI strip, cost-over-time area chart, agent/model tables, recent sessions. Top-down, chart-led.
- **B · Workbench** — persistent filter rail, agent selection, dense period table, model-breakdown detail. Master-detail, table-first.
- **C · Calendar** — 90-day cost heatmap as the primary navigation, with a day drawer. Time-first, drill-down.
- **D · Combined** — B's rail + main layout with A's charts; the default. Charts always show the all-agents overview and overlay the agent selected in the rail, and each KPI pairs the filtered value with the all-agents number.

All four read the same data: real local usage from the ccusage CLI.

## Verdict

The chosen direction is **D**: B's persistent filter rail and dense period table, with A's charts above it. The rule the charts follow is **overview plus filtered context** — the all-agents series stays visible as a muted dashed line, the rail's agent selection is drawn on top in its own colour, and unfiltered KPIs fall back to single-series wording. Calendar (C) was not chosen as the primary navigation.

In **Sessions**, selecting a row opens that session's model breakdown in a right-side drawer instead of pushing a panel below the table, so the list stays in place while you compare sessions. Period views (Daily/Weekly/Monthly) keep the inline breakdown under the table.

A, B, and C stay in the folder as the exploration that produced D; they are not candidates anymore.

## Run it

From the repo root:

```bash
just ui-prototype
```

or:

```bash
node apps/usage-ui-prototype/serve.mjs
```

Open <http://127.0.0.1:4317>. The server binds to `127.0.0.1` only and keeps the report in memory.

The server looks for the CLI at, in order: `$CCUSAGE_BIN`, `rust/target/release/ccusage[.exe]`, `rust/target/debug/ccusage[.exe]`, then `ccusage` on `PATH`. Data is fetched on first load and again when you press **Refresh**; nothing is written to disk or committed.

## Constraints of this prototype

- No dependencies and no build step — plain ES modules and a Node `http` server. The real app will be Svelte + Vite (decided during grilling); this prototype is only a visual probe.
- No persistence, no tests, no error handling beyond what keeps it runnable.
- Uses real project paths and costs from local logs in memory. Do not commit screenshots or exported JSON without scrubbing them.
