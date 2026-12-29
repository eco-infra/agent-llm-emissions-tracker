import assert from "node:assert/strict"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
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

test("runDoctor and installStatusLine resolve installPath from installed_plugins.json", async () => {
  const dir = await mkdtemp(join(tmpdir(), "claude-eco-doctor-reg-"))
  try {
    const pluginsDir = join(dir, "plugins")
    await mkdir(pluginsDir, { recursive: true })
    await writeFile(
      join(pluginsDir, "installed_plugins.json"),
      JSON.stringify({
        version: 2,
        plugins: {
          "eco-infra-emissions-tracker@eco-infra": [
            {
              scope: "user",
              installPath: pkgRoot,
              version: "0.1.1",
            },
          ],
        },
      }),
      "utf8",
    )

    const installResult = await installStatusLine({ dataDir: dir })
    assert.equal(installResult.changed, true)

    const report = await runDoctor({ dataDir: dir })
    assert.equal(
      report.ok,
      true,
      `Expected doctor to resolve installed_plugins.json, got: ${JSON.stringify(report.checks, null, 2)}`,
    )
    assert.equal(report.pluginDir, pkgRoot)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
