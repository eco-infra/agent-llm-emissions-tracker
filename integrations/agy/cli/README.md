# @eco-infra/agy-cli-emissions-tracker

Google Antigravity CLI (`agy`) integration for [`@eco-infra/light-llm-emissions-calculation-engine`](https://github.com/eco-infra/light-llm-emissions-calculation-engine).

Tested against `agy` CLI `1.6.5` plugin validation (`agy plugin validate --strict`).

## Features

- **Lifecycle Hooks (`hooks.json`):** Captures `SessionStart`, `PreInvocation`, `PostInvocation`, and `Stop` events, extracting completed `MODEL` / `PLANNER_RESPONSE` token usage from the conversation `transcript.jsonl`.
- **Live Terminal Status Line:** Displays cumulative emissions in the same compact style as the OpenCode integration (`CO2e: 0.33 g (0.69 Wh) | 1 call`).
- **Session Persistence & Concurrency Safety:** Stores per-conversation tracking records under `~/.gemini/antigravity-cli/eco-infra-emissions/sessions/` using advisory file locking and atomic writes.
- **End-of-Session Reports:** Marks sessions completed on `Stop` and provides compact or detailed text/JSON reports via `eco-agy-emissions report`.
- **Shared Calculation Engine:** Delegates all energy, grid carbon-intensity, and aggregation math to `@eco-infra/light-llm-emissions-calculation-engine`.

## Installation

> [!NOTE]
> Antigravity Plugin Marketplace listing is planned. Until then, install via npm.

### 1. Install the npm package and register the `agy` plugin

```bash
npm install -g @eco-infra/agy-cli-emissions-tracker
agy plugin install "$(npm root -g)/@eco-infra/agy-cli-emissions-tracker"
```

### 2. Enable the live status line and verify

```bash
agy-eco-infra statusline-install
agy-eco-infra doctor
```

## Usage

1. **Start a fresh `agy` session:** Run `agy` as usual. Once the plugin and status line are configured, emissions are tracked automatically on every model invocation and displayed live in the Antigravity CLI status line:
   ```text
   CO2e: 0.33 g (0.69 Wh) | 1 call
   ```
   *(If you already had an `agy` TUI session open before running `statusline-install`, start a new session for `settings.json` changes to take effect.)*
2. **View session reports:** Retrieve the latest or a specific conversation's breakdown at any time:
   ```bash
   agy-eco-infra report
   agy-eco-infra report <conversationId>
   agy-eco-infra report --compact
   agy-eco-infra report --json
   ```
3. **Check health:** Run `agy-eco-infra doctor` if the status line does not appear or you want to verify hook registration and session storage.

### Local Development (Monorepo)

In a `pnpm` workspace, `integrations/agy/cli/node_modules` contains symlinks into the root `.pnpm` store. `pnpm --filter @eco-infra/agy-cli-emissions-tracker package` bundles `@eco-infra/light-llm-emissions-calculation-engine` and its data registries into standalone ESM files with `esbuild` and emits a clean, symlink-free plugin directory at `integrations/agy/cli/dist-plugin`:

```bash
pnpm install
pnpm --filter @eco-infra/agy-cli-emissions-tracker package
agy plugin validate --strict ./integrations/agy/cli/dist-plugin
agy plugin install ./integrations/agy/cli/dist-plugin
agy plugin list
```

Then enable the status line and verify the installation:

```bash
node ~/.gemini/config/plugins/eco-infra-emissions-tracker/dist/cli.js statusline-install
node ~/.gemini/config/plugins/eco-infra-emissions-tracker/dist/cli.js doctor
```

### Status Line Setup Details

Antigravity CLI configures its status line in `~/.gemini/antigravity-cli/settings.json` rather than activating it automatically on plugin install.

`statusline-install` preserves existing settings, points to the installed plugin's `dist/statusline/index.js`, and refuses to overwrite an existing `statusLine` unless `--force` is passed (backing up the previous `statusLine` first):

```bash
agy-eco-infra statusline-install --force
```

#### Manual configuration (`~/.gemini/antigravity-cli/settings.json`)

```json
{
  "statusLine": {
    "type": "command",
    "command": "node \"~/.gemini/config/plugins/eco-infra-emissions-tracker/dist/statusline/index.js\"",
    "stack_with_default": true
  }
}
```

## Configuration

Create `~/.gemini/antigravity-cli/eco-infra-emissions.json` (all fields are optional and fall back to defaults):

```json
{
  "region": "world-average",
  "display": {
    "mode": "compact",
    "showEnergy": true,
    "showEmissions": true,
    "showTokens": false,
    "showModel": false,
    "color": false
  },
  "tracking": {
    "enabled": true,
    "persistSessions": true
  }
}
```

- **`region`**: Electricity grid region (`"world-average"`, ISO 3166-1 alpha-2 codes such as `"FI"`, `"US"`, `"DE"`, or any valid `@eco-infra/light-llm-emissions-calculation-engine` registry key).
- **`display.mode`**: `"compact"` (total tokens) or `"detailed"` (input/output token split and invocation count).
- **`display.color`**: Enable or disable ANSI colour codes in the status line.
- **`tracking.enabled`**: Set to `false` to disable hook tracking and status-line output.

## Token Accounting & Estimation Methodology

- **Measured vs. Estimated:**
  - **Measured (from Antigravity `transcript.jsonl`):** Completed `MODEL` / `PLANNER_RESPONSE` step counts (`step_index`), `model`, `input_tokens` (active non-cached input tokens), `cache_read_tokens`, `output_tokens`, and optional `reasoning_tokens` / `thinking_tokens`.
  - **Estimated (by `@eco-infra/light-llm-emissions-calculation-engine`):** Energy consumption (`Wh`), operational carbon emissions (`g CO₂e`), model family fallback when a model ID is not yet in the engine's model registry, and confidence / energy boundary metadata.
- **Token & Boundary Contract:**
  - Cached input tokens (`cache_read_tokens`, `cache_write_tokens` / `cache_creation_*`) are excluded from `inputTokens`.
  - Reasoning/thinking tokens are merged into `outputTokens` without double-counting.
  - Each step is assigned a stable `callId` (`<conversationId>:step:<step_index>`) so rereading `transcript.jsonl` across hooks never inflates cumulative emissions.

## End-of-Session Report Retrieval

Because Antigravity lifecycle hooks communicate via strict `stdout` JSON (and arbitrary hook `stdout` is rejected by protojson), the `Stop` hook persists the completed session summary and updates the status line (`done`). Retrieve the full report at any time with:

```bash
# Detailed breakdown for the latest session
agy-eco-infra report

# Specific conversation ID, compact mode, or JSON
agy-eco-infra report <conversationId>
agy-eco-infra report --compact
agy-eco-infra report --json
```

## Troubleshooting

- **Status line shows `0.00 g`:** Verify the plugin is enabled with `agy plugin list` and run `agy-eco-infra doctor` to confirm `hooks.json` and `settings.json` are wired up.
- **No session found for `report`:** Ensure `tracking.enabled` and `tracking.persistSessions` are `true` and that at least one model invocation completed.
- **Plugin validation:** Run `agy plugin validate --strict "$(npm root -g)/@eco-infra/agy-cli-emissions-tracker"` (or `./integrations/agy/cli/dist-plugin` in local dev) to inspect manifest and hook discovery.

## Uninstallation

```bash
# Restore previous statusLine (or remove Eco-Infra statusLine)
agy-eco-infra statusline-uninstall

# Uninstall the Antigravity CLI plugin
agy plugin uninstall eco-infra-emissions-tracker

# Optionally remove the global npm package
npm uninstall -g @eco-infra/agy-cli-emissions-tracker
```
