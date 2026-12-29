import { cpSync, mkdirSync, rmSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const __dirname = dirname(fileURLToPath(import.meta.url))
const pkgRoot = resolve(__dirname, "..")
const outDir = resolve(pkgRoot, "dist-plugin")

rmSync(outDir, { recursive: true, force: true })
mkdirSync(outDir, { recursive: true })

for (const file of ["package.json", "README.md"]) {
  cpSync(resolve(pkgRoot, file), resolve(outDir, file), { dereference: true })
}

for (const dir of [".claude-plugin", "hooks", "skills"]) {
  cpSync(resolve(pkgRoot, dir), resolve(outDir, dir), { recursive: true, dereference: true })
}

const bundledEntries = [
  "dist/index.js",
  "dist/cli.js",
  "dist/statusline/index.js",
  "dist/hooks/session-start.js",
  "dist/hooks/post-tool-use.js",
  "dist/hooks/stop.js",
  "dist/hooks/session-end.js",
]

for (const rel of bundledEntries) {
  const dest = resolve(outDir, rel)
  mkdirSync(dirname(dest), { recursive: true })
  cpSync(resolve(pkgRoot, rel), dest, { dereference: true })
}

for (const dir of ["dist/data", "data"]) {
  cpSync(resolve(pkgRoot, dir), resolve(outDir, dir), { recursive: true, dereference: true })
}

console.log(`Packaged self-contained Claude Code plugin at ${outDir}`)
