# 05: Sessions view with a right-side detail drawer

**What to build:**

A Sessions View tab that replaces the period table with a Session list. Rows show a shortened Session id, Agent, last activity, Cost, and Tokens, sorted by last activity descending and capped at 50 with an explicit "showing 50 of N" note when there are more. The list respects the rail's range and Agent filter.

Clicking a Session row opens a right-side drawer with that Session's Model breakdown: cost bars plus a token table for input, output, and cache read. The drawer overlays the main column without pushing or scrolling the list, so Sessions can be compared in place. It closes from its own button, Escape, or a backdrop click; focus moves into the drawer on open and returns to the row on close. Closing does not clear the filters or the list position, and no inline detail panel appears under the Sessions table.

**Blocked by:** #04

**Status:** ready-for-agent

- [ ] Sessions tab lists Sessions in the window and Agent filter, sorted by last activity descending
- [ ] The list is capped at 50 with a "showing 50 of N" note; smaller lists show all rows
- [ ] Rows show shortened id, Agent label, last activity, Cost, and Tokens
- [ ] Clicking a row opens a right-side drawer with Model cost bars and input/output/cache-read token columns
- [ ] The drawer does not move the list; it closes via button, Escape, or backdrop, with focus restored to the row
- [ ] The Sessions View shows no inline breakdown under the table
- [ ] Derivation tests cover session window filtering (including the upper bound), Agent filtering, sorting, cap counts, and shortened ids
- [ ] Typecheck, lint, and tests pass
