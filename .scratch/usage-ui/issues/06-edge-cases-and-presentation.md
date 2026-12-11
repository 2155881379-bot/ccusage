# 06: Edge-case and presentation pass

**What to build:**

A finishing pass that makes the approved design hold up against real, messy local data and real windows.

Cover: windows and Agents with zero Usage; Models with no pricing and Models with estimated pricing; a machine with many Agents (the full supported set) and long Agent labels; long Model names and Session ids; a single-day window and an All-time window; narrow browser widths where the rail stacks above the main column and tables scroll horizontally; keyboard-only use of the rail, View tabs, table rows, and drawer; and a failed Refresh that keeps the previous data visible while showing the error.

Also finish the run story: the documented recipe works from a clean checkout, the README explains the CLI discovery order and `CCUSAGE_BIN`, and a manual smoke run against real data cross-checks the 30-day KPI Cost against a direct `ccusage daily --json` window total.

No new product behavior is introduced; this ticket closes correctness and presentation gaps in what tickets 01–05 built.

**Blocked by:** #03, #04, #05

**Status:** ready-for-agent

- [ ] Empty windows and empty Agents render zeroed, explanatory states with working controls
- [ ] Unpriced and estimated Models are legible in Top models and breakdowns, and color is never the only Agent cue
- [ ] The full supported Agent set, long labels, long Model names, and long Session ids do not overflow or break layout
- [ ] Narrow windows stack the rail and keep tables horizontally scrollable; desktop layout stays as approved
- [ ] Rail, tabs, rows, and drawer are keyboard-operable with visible focus; Escape closes the drawer
- [ ] A failed Refresh preserves the last good data and shows a non-blocking error
- [ ] README documents startup, CLI discovery, and `CCUSAGE_BIN`; the documented command works from a clean checkout
- [ ] A manual smoke run against real local data cross-checks the 30-day Cost KPI against the CLI
- [ ] Typecheck, lint, tests, and the production build pass
