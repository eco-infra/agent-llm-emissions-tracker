# @eco-infra/opencode-tui-emissions-tracker

OpenCode V2 TUI integration for [`@eco-infra/light-llm-emissions-calculation-engine`](https://github.com/eco-infra/light-llm-emissions-calculation-engine).

## Installation

### Via OpenCode CLI

```bash
opencode plugin add @eco-infra/opencode-tui-emissions-tracker
```

### Manual Configuration (`cli.json`)

Add `@eco-infra/opencode-tui-emissions-tracker` to `~/.config/opencode/cli.json`:

```json
{
  "$schema": "https://opencode.ai/v2/cli.json",
  "plugins": [
    "@eco-infra/opencode-tui-emissions-tracker"
  ]
}
```

To set a default electricity grid region (ISO 3166-1 alpha-2 or calculation-engine registry key, defaulting to `"world-average"`):

```json
{
  "$schema": "https://opencode.ai/v2/cli.json",
  "plugins": [
    {
      "package": "@eco-infra/opencode-tui-emissions-tracker",
      "options": {
        "region": "FI"
      }
    }
  ]
}
```

### Local Development

Point `plugins` in `~/.config/opencode/cli.json` to the built package directory:

```json
{
  "plugins": [
    "/path/to/agent-llm-emissions-tracker/integrations/opencode/tui"
  ]
}
```

## Features

- **Right Sidebar Widget:** Renders live session energy (`Wh`) and operational emissions (`g CO2e`) in the `sidebar.content` slot.
- **Breakdown Command (`ctrl+e`):** Registers the `eco.show-emissions` command (also available in the command palette) to display a detailed token, call, and confidence breakdown toast.
- **Token & Boundary Contract:** Excludes cached input tokens (`cache.read`, `cache.write`) from `inputTokens`, merges `reasoning` tokens into `outputTokens`, and deduplicates calls by message ID.
