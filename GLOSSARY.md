# ccusage

ccusage reads local usage data from coding-agent CLIs and turns it into daily, weekly, monthly, session, and block reports. This glossary fixes the vocabulary shared by the CLI, the JSON output, and the usage UI.

## Language

### Data origins

**Agent**:
One of the coding-agent CLIs whose local **Usage** data ccusage reads, such as Claude Code, Codex, or Gemini CLI. The CLI and JSON call this field `agent`.
_Avoid_: source, tool

**Source**:
A concrete local place **Usage** is read from, such as a log directory, a file set, or a SQLite database. One **Agent** may have several **Sources**, for example multiple Codex homes.
_Avoid_: using **Source** for an **Agent**

**Adapter**:
The Rust crate under `rust/adapters/<agent>` that implements reading one **Agent**. An internal implementation term, never shown in the UI.
_Avoid_: source (as a synonym), integration

**Provider**:
The model vendor or hosting service that supplies and bills a **Model**, such as Anthropic, OpenAI, OpenRouter, Bedrock, or Ollama.
_Avoid_: agent, vendor

**Model**:
A specific model identity recorded in **Usage**, such as `claude-sonnet-4-5` or `gpt-5.2`.
_Avoid_: provider

### Usage and cost

**Usage**:
Token consumption recorded in an **Agent**'s local logs.
_Avoid_: traffic

**Cost**:
The dollar value of **Usage**, either recorded by the **Agent** or calculated from **Model** pricing.
_Avoid_: price, spend

### Reports and views

**Report**:
A CLI output for one period kind: daily, weekly, monthly, session, or blocks.
_Avoid_: view (for CLI output)

**Unified report**:
A **Report** that covers every detected **Agent**.
_Avoid_: all report, global report

**Focused report**:
A **Report** that covers one **Agent**, such as `ccusage codex daily`.
_Avoid_: per-agent report

**Section**:
One **Report** inside a single CLI output produced with `--sections`.
_Avoid_: view

**View**:
The table granularity in the usage UI: Daily, Weekly, Monthly, or Sessions.
_Avoid_: report, page, screen

**Breakdown**:
The per-**Model** split of **Cost** and **Tokens** for a **Period** row or **Session**.
_Avoid_: detail, drill-down

**Period**:
The bucket key of a **Report** row: a date, a week, a month, or a session ID. Internal and JSON-only; never a UI term.
_Avoid_: using **Period** for a UI date range

**Session**:
One conversation of one **Agent**, identified by a session ID.
_Avoid_: thread

**Turn**:
One exchange inside a **Session**: a user message plus every **Request** it triggered. The unit of per-conversation usage detail in the usage UI.
_Avoid_: round, exchange, message

**Request**:
One API call recorded inside a **Session**. A **Turn** typically contains several Requests (tool loops).
_Avoid_: call (in UI copy), turn (for a single API call)

**Block**:
A Claude Code 5-hour billing window.
_Avoid_: billing window

**Project**:
A working directory or project recorded by an **Agent**, used to group **Usage**.
_Avoid_: workspace

**Statusline**:
A one-shot compact summary of **Usage** rendered for a host integration.
_Avoid_: provider
