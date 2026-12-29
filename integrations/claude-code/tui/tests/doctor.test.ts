import assert from "node:assert/strict"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"
import { installStatusLine, runDoctor } from "../dist/index.js"

const __dirname = dirname(fileURLToPath(import.meta.url))
const pkgRoot = resolve(__dirname, "..")

test("runDoctor passes all checks against built plugin and configured settings", async () => {
  const dir = await mkdtemp(join(tmpdir(), "claude-eco-doctor-"))
  try {
    const statuslineCmd = `node ${JSON.stringify(resolve(pkgRoot, "dist", "statusline", "index.js"))}`
    await installStatusLine({ dataDir: dir, command: statuslineCmd })

    const report = await runDoctor({ pluginDir: pkgRoot, dataDir: dir })
    assert.equal(
      report.ok,
      true,
      `Expected doctor to pass, got: ${JSON.stringify(report.checks, null, 2)}`,
    )
    assert.equal(report.checks.length, 8)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
