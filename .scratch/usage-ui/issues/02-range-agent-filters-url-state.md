# 02: Filter by range and Agent, with URL state

**What to build:**

A persistent left rail that controls every number on screen. The rail offers 7d, 30d, 90d, and All presets (default 30d) and lists All agents plus every Agent with Usage in the selected window, ranked by Cost, each row showing its label, Cost, and a share bar. The header states the active window and its date span. The KPI strip now reflects the selection; with one Agent selected, each KPI pairs the filtered value with the all-Agents context (Cost share, Tokens and Sessions "of …" totals, all-Agents average per day).

Range means calendar days ending on the newest day present in the data: 30d is the 30 days ending there, all-time starts at the oldest day. Filtering happens in the browser over the one loaded payload, so changes are instant and never re-run the CLI.

Range, Agent, and View live in the URL as `range`, `agent`, and `view`; reload and browser back/forward restore them, and invalid values fall back to defaults. Selecting an Agent with no Usage in the window keeps it selected and shows an explicit no-Usage state with zeroed KPIs and a clear way back to All agents. Changing a filter clears any selected table row.

**Blocked by:** #01

**Status:** ready-for-agent

- [ ] Rail shows 7d/30d/90d/All with 30d selected on first load, and the correct window label and date span
- [ ] Agent list is derived from the data for the window, cost-ranked with share bars, and includes every Agent that has Usage
- [ ] Changing range or Agent updates KPIs, header, and rail totals without another CLI run
- [ ] Selecting one Agent shows filtered KPIs alongside all-Agents comparisons; All agents shows single values
- [ ] `range`, `agent`, and `view` round-trip through the URL; reload and back/forward restore the state; invalid values fall back
- [ ] An Agent with no Usage in the window renders a clear empty state rather than blank KPIs, and All agents remains reachable
- [ ] Derivation tests cover window bounds for 7/30/90/all, zero-fill anchors, Agent totals, filtered sums, session counts, and URL parsing
- [ ] Typecheck, lint, and tests pass
