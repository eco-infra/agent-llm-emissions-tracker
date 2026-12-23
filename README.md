# agent-llm-emissions-tracker

[![CI](https://github.com/eco-infra/agent-llm-emissions-tracker/actions/workflows/ci.yml/badge.svg)](https://github.com/eco-infra/agent-llm-emissions-tracker/actions/workflows/ci.yml)
[![License: ISC](https://img.shields.io/badge/License-ISC-blue.svg)](./LICENSE)

Monorepo of agent and AI system integrations powered by [`@eco-infra/light-llm-emissions-calculation-engine`](https://github.com/eco-infra/light-llm-emissions-calculation-engine).

## Integrations

- [`@eco-infra/opencode-tui-emissions-tracker`](./integrations/opencode/tui) — OpenCode V2 TUI sidebar widget and `ctrl+e` breakdown command.

## Structure

```text
.
├── .github/              # Issue templates, PR template, CI & npm publish workflows
├── integrations/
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
