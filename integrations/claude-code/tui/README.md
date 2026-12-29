# @eco-infra/claude-code-tui-emissions-tracker

Claude Code TUI integration for [`@eco-infra/light-llm-emissions-calculation-engine`](https://github.com/eco-infra/light-llm-emissions-calculation-engine).

## Features

- **Standard Claude Code Plugin Layout (`.claude-plugin/plugin.json`):** Bundles lifecycle hooks (`hooks/hooks.json`) and a `/eco-infra-emissions-tracker:emissions` skill (`skills/emissions/SKILL.md`).
- **Lifecycle Hooks (`hooks/hooks.json`):** Captures `SessionStart`, `PostToolUse`, `Stop`, and `SessionEnd` events, extracting `assistant` token usage from Claude Code's session JSONL (`transcript_path`).
- **Live Terminal Status Line:** Displays cumulative emissions in the Eco-Infra compact format (`CO2e: 0.33 g (0.70 Wh) | 1 call`).
- **Session Persistence & Concurrency Safety:** Stores per-session tracking records under `~/.claude/eco-infra-emissions/sessions/` using advisory file locking and atomic writes.
- **End-of-Session Reports:** Marks sessions completed on `SessionEnd` and provides compact or detailed text/JSON reports via `claude-eco-infra report`.
- **Shared Calculation Engine:** Delegates all energy, grid carbon-intensity, and aggregation math to `@eco-infra/light-llm-emissions-calculation-engine`.

## Installation

> [!NOTE]
> Submission to the official Claude Code Plugin Marketplace (`claude-plugins-official`) is planned. Once listed, installation will simplify to `claude plugin install eco-infra-emissions-tracker@claude-plugins-official`. Until then, install via this repository's marketplace manifest (which fetches `@eco-infra/claude-code-tui-emissions-tracker` from npm).

### 1. Install the Claude Code plugin

```bash
claude plugin install eco-infra-emissions-tracker --marketplace eco-infra/agent-llm-emissions-tracker
```

### 2. Enable the live status line and verify

`SessionStart` automatically configures `statusLine` in `~/.claude/settings.json` on your first session if no `statusLine` is already set (taking effect on the next session) and keeps it updated across plugin upgrades. To configure it immediately before starting Claude Code, run:

```bash
npx @eco-infra/claude-code-tui-emissions-tracker statusline-install
npx @eco-infra/claude-code-tui-emissions-tracker doctor
```

## Usage

1. **Start a Claude Code session:** Run `claude` with the plugin loaded. Emissions are tracked automatically on tool uses and turn completions and displayed live in the Claude Code status line:
   ```text
   CO2e: 0.33 g (0.70 Wh) | 1 call
   ```
2. **View session reports:** Retrieve the latest or a specific session's breakdown at any time via CLI or via `/eco-infra-emissions-tracker:emissions` inside Claude Code:
   ```bash
   claude-eco-infra report
   claude-eco-infra report <sessionId>
   claude-eco-infra report --compact
   claude-eco-infra report --json
   ```
3. **Check health:** Run `claude-eco-infra doctor` to verify plugin manifest, hook executables, `settings.json` status line, and calculation engine registries.

### Local Development (Monorepo)

`pnpm --filter @eco-infra/claude-code-tui-emissions-tracker package` bundles `@eco-infra/light-llm-emissions-calculation-engine` and its data registries into standalone ESM files with `esbuild` and emits a clean, symlink-free plugin directory at `integrations/claude-code/tui/dist-plugin`:

```bash
pnpm install
pnpm --filter @eco-infra/claude-code-tui-emissions-tracker package
claude --plugin-dir ./integrations/claude-code/tui/dist-plugin
```

### Status Line Setup Details

Claude Code configures its status line in `~/.claude/settings.json`.

`statusline-install` preserves existing settings, points to `dist/statusline/index.js`, and refuses to overwrite an existing `statusLine` unless `--force` is passed (backing up the previous `statusLine` first):

```bash
claude-eco-infra statusline-install --force
```

#### Manual configuration (`~/.claude/settings.json`)

```json
{
  "statusLine": {
    "type": "command",
    "command": "node \"/path/to/eco-infra-emissions-tracker/dist/statusline/index.js\"",
    "padding": 0
  }
}
```

## Configuration

Create `~/.claude/eco-infra-emissions.json` (all fields are optional and fall back to defaults):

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

## Token Accounting & Estimation Methodology

- **Measured (from Claude Code `transcript_path` JSONL):** `assistant` entries with `message.usage` (or top-level `usage`), including `input_tokens`, `cache_read_input_tokens`, `cache_creation_input_tokens`, and `output_tokens`.
- **Estimated (by `@eco-infra/light-llm-emissions-calculation-engine`):** Energy consumption (`Wh`), operational carbon emissions (`g CO₂e`), model family fallback (`haiku` -> `small`, `sonnet` -> `mid`, `opus` -> `frontier`), and confidence metadata.
- **Token & Boundary Contract:**
  - Cached input tokens (`cache_read_input_tokens`, `cache_creation_input_tokens`) are excluded from `inputTokens`.
  - Streaming entries sharing the same `message.id` / `requestId` are deduplicated so only the final token counts are counted.

## Uninstallation

```bash
# Restore previous statusLine (or remove Eco-Infra statusLine)
claude-eco-infra statusline-uninstall

# Optionally remove the global npm package
npm uninstall -g @eco-infra/claude-code-tui-emissions-tracker
```
