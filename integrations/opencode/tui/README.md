# @eco-infra/opencode-tui-emissions-tracker

OpenCode TUI integration for [`@eco-infra/light-llm-emissions-calculation-engine`](https://github.com/eco-infra/light-llm-emissions-calculation-engine).

## Features

- Normalizes OpenCode token metrics (`input`, `output`, `reasoning`, `cache`) according to the calculation engine's token contract (excluding cached input tokens and merging reasoning tokens into output tokens).
- Deduplicates repeated `message.updated` events by `callId` via `aggregateEmissions`.
- Provides `OpenCodeSessionTracker`, TUI badge/call formatters, and a `createOpenCodeEmissionsPlugin` TUI plugin factory.
