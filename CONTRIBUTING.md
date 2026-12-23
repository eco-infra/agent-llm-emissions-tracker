# Contributing to `agent-llm-emissions-tracker`

Thank you for your interest in contributing! This monorepo houses agent and AI system integrations powered by [`@eco-infra/light-llm-emissions-calculation-engine`](https://github.com/eco-infra/light-llm-emissions-calculation-engine).

---

## Core Design Standards

1. **Delegate calculation to the engine:** All energy and carbon-intensity math belongs in `@eco-infra/light-llm-emissions-calculation-engine`, not in individual integrations.
2. **Follow the Token & Boundary Contract:**
   - Exclude cached input tokens (`cache.read`, `cache.write`) before passing `inputTokens` to `estimateEmissions`.
   - Merge reasoning/thinking tokens into `outputTokens` (never double-count).
   - Provide a stable `callId` per inference call so `aggregateEmissions` can deduplicate repeated events.
3. **Strict TypeScript & ESM:** Extend `tsconfig.base.json`, target Node.js `>=22`, and keep `strict: true` with `NodeNext` module resolution.
4. **Native Node test runner:** Write tests in `tests/*.test.ts` using `node:test` and `node:assert/strict`.
5. **Minimal runtime dependencies:** Keep host SDKs (`@opencode/plugin`, `solid-js`, etc.) as optional `peerDependencies` and `devDependencies` when provided by the host runtime.

---

## Development Workflow

1. **Branch from `main`** using a descriptive branch name:
   - `feat/...` for new integrations or features
   - `fix/...` for bug fixes
   - `docs/...` for documentation updates
2. **Install dependencies:**
   ```bash
   pnpm install
   ```
3. **Verify locally before opening a PR:**
   ```bash
   pnpm typecheck
   pnpm build
   pnpm test
   ```
4. **Open a Pull Request** against `main` using the PR template.

---

## Adding a New Integration

1. Create `integrations/<agent-or-provider>/<surface>/` (for example `integrations/claude-code/hooks/`).
2. Add a `package.json` with:
   - Scoped name under `@eco-infra/...`
   - `"type": "module"`
   - `"publishConfig": { "access": "public" }`
   - `build`, `typecheck`, `test`, `clean`, and `prepublishOnly` scripts
   - `@eco-infra/light-llm-emissions-calculation-engine` in `dependencies`
3. Add a `tsconfig.json` extending `../../../tsconfig.base.json`.
4. Add unit tests under `tests/*.test.ts` runnable via `node --test tests/*.test.ts`.
5. `pnpm-workspace.yaml` automatically discovers `integrations/*/*`.
