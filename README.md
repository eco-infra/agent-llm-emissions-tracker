# agent-llm-emissions-tracker

[![CI](https://github.com/eco-infra/agent-llm-emissions-tracker/actions/workflows/ci.yml/badge.svg)](https://github.com/eco-infra/agent-llm-emissions-tracker/actions/workflows/ci.yml)
[![License: ISC](https://img.shields.io/badge/License-ISC-blue.svg)](./LICENSE)

**Track the carbon footprint and energy usage of your AI coding agents right from your terminal.**

`agent-llm-emissions-tracker` is a plugin repository for tracking LLM emissions across many AI agents and terminal interfaces. Each plugin hooks into an agent's session lifecycle, estimates energy consumption (`Wh`) and carbon emissions (`CO2e`) from model token usage, and displays live feedback in your terminal alongside session reports—without getting in the way of your workflow.

## Why Use This?

- **Multi-agent coverage:** Install dedicated plugins for different AI coding agents from one place—currently supporting OpenCode, Google Antigravity CLI (`agy`), and Claude Code, with room for more.
- **Live terminal visibility:** See cumulative emissions as your agent works (for example, `CO2e: 0.33 g (0.69 Wh) | 1 call`) and inspect detailed breakdowns after a session.
- **Consistent calculations:** Every integration is powered by [`@eco-infra/light-llm-emissions-calculation-engine`](https://github.com/eco-infra/light-llm-emissions-calculation-engine), ensuring consistent energy, grid carbon-intensity, and aggregation math across all supported agents.

## Supported Integrations

Pick the plugin for your AI agent below to get started:

| Integration | Package | Install / Docs |
| --- | --- | --- |
| OpenCode V2 TUI | `@eco-infra/opencode-tui-emissions-tracker` | `opencode plugin add @eco-infra/opencode-tui-emissions-tracker` ([README](./integrations/opencode/tui/README.md)) |
| Google Antigravity CLI (`agy`) | `@eco-infra/agy-cli-emissions-tracker` | `npm install -g @eco-infra/agy-cli-emissions-tracker && agy plugin install "$(npm root -g)/@eco-infra/agy-cli-emissions-tracker" && agy-eco-infra statusline-install` ([README](./integrations/agy/cli/README.md)) |
| Claude Code TUI (`claude`) | `@eco-infra/claude-code-tui-emissions-tracker` | `claude plugin install eco-infra-emissions-tracker --marketplace eco-infra/agent-llm-emissions-tracker` ([README](./integrations/claude-code/tui/README.md)) |

Want to see your favorite agent supported? Check out [CONTRIBUTING.md](./CONTRIBUTING.md) to add a new integration.

## Repository Structure

```text
.
├── .claude-plugin/       # Claude Code marketplace manifest (npm plugin catalog)
├── .github/              # Issue templates, PR template, CI & npm publish workflows
├── integrations/
│   ├── agy/
│   │   └── cli/          # Google Antigravity CLI emissions tracking integration
│   ├── claude-code/
│   │   └── tui/          # Claude Code TUI emissions tracking integration
│   └── opencode/
│       └── tui/          # OpenCode TUI emissions tracking integration
├── packages/             # Shared internal utilities (as needed)
├── CONTRIBUTING.md
├── CODE_OF_CONDUCT.md
├── SECURITY.md
├── LICENSE
├── package.json
├── pnpm-workspace.yaml
└── tsconfig.base.json
```

## Development

```bash
pnpm install
pnpm typecheck
pnpm build
pnpm test
```

## Documentation & Community

- [CONTRIBUTING.md](./CONTRIBUTING.md) — Guide for code contributions and adding new agent integrations.
- [SECURITY.md](./SECURITY.md) — Vulnerability reporting policy.
- [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md) — Community standards.
