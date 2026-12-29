---
name: emissions
description: Show LLM energy consumption and CO2e emissions for the current or latest Claude Code session.
---

# Session Emissions Report

When the user invokes this skill or asks about energy usage or carbon emissions for their Claude Code session, run the Eco-Infra report CLI using the Bash tool:

```bash
node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" report
```

If the user asks for JSON output or a compact summary, pass `--json` or `--compact` respectively. Present the returned breakdown clearly, noting that energy (`Wh`) and carbon emissions (`g CO2e`) are estimated by `@eco-infra/light-llm-emissions-calculation-engine` from measured session token counts.
