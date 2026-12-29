import { chmodSync, cpSync, existsSync, mkdirSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { build } from "esbuild"

const __dirname = dirname(fileURLToPath(import.meta.url))
const pkgRoot = resolve(__dirname, "..")

const entryPoints = [
  "src/index.ts",
  "src/cli.ts",
  "src/statusline/index.ts",
  "src/hooks/session-start.ts",
  "src/hooks/pre-invocation.ts",
  "src/hooks/post-invocation.ts",
  "src/hooks/stop.ts",
]

await build({
  absWorkingDir: pkgRoot,
  entryPoints,
  outdir: "dist",
  outbase: "src",
  bundle: true,
  platform: "node",
  target: "node22",
  format: "esm",
  packages: "bundle",
  sourcemap: true,
  logLevel: "info",
})

// Copy calculation-engine JSON registries so `new URL("../data/*.json", import.meta.url)`
// resolves cleanly from both `dist/*` (=> `../data`) and `dist/hooks/*` / `dist/statusline/*` (=> `dist/data`).
const engineDataDir = resolve(
  pkgRoot,
  "node_modules",
  "@eco-infra",
  "light-llm-emissions-calculation-engine",
  "data",
)

if (!existsSync(engineDataDir)) {
  throw new Error(`Calculation engine data directory not found at ${engineDataDir}`)
}

for (const target of [resolve(pkgRoot, "dist", "data"), resolve(pkgRoot, "data")]) {
  mkdirSync(target, { recursive: true })
  cpSync(engineDataDir, target, { recursive: true, dereference: true })
}

const executables = [
  resolve(pkgRoot, "dist", "cli.js"),
  resolve(pkgRoot, "dist", "statusline", "index.js"),
  resolve(pkgRoot, "dist", "hooks", "session-start.js"),
  resolve(pkgRoot, "dist", "hooks", "pre-invocation.js"),
  resolve(pkgRoot, "dist", "hooks", "post-invocation.js"),
  resolve(pkgRoot, "dist", "hooks", "stop.js"),
]

for (const file of executables) {
  if (existsSync(file)) {
    chmodSync(file, 0o755)
  }
}
