import assert from "node:assert/strict"
import { execFile } from "node:child_process"
import { chmod, cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { describe, it } from "node:test"
import { promisify } from "node:util"
import {
  AgySessionStore,
  formatDoctorReport,
  installStatusLine,
  runDoctor,
} from "../dist/index.js"

const execFileAsync = promisify(execFile)

describe("doctor & installed statusline verification", () => {
  it("resolves installed plugin path in statusline-install and passes all doctor checks", async () => {
    const root = await mkdtemp(join(tmpdir(), "eco-agy-doctor-"))
    const pluginDir = join(root, "plugins", "eco-infra-emissions-tracker")
    const dataDir = join(root, "data")

    try {
      await mkdir(join(pluginDir, "dist", "hooks"), { recursive: true })
      await mkdir(join(pluginDir, "dist", "statusline"), { recursive: true })
      await mkdir(dataDir, { recursive: true })

      await cp(resolve("plugin.json"), join(pluginDir, "plugin.json"))
      await cp(resolve("hooks.json"), join(pluginDir, "hooks.json"))
      await cp(resolve("dist/statusline/index.js"), join(pluginDir, "dist/statusline/index.js"))
      await chmod(join(pluginDir, "dist/statusline/index.js"), 0o755)

      for (const hook of ["session-start.js", "pre-invocation.js", "post-invocation.js", "stop.js"]) {
        const dest = join(pluginDir, "dist/hooks", hook)
        await cp(resolve("dist/hooks", hook), dest)
        await chmod(dest, 0o755)
      }

      const installRes = await installStatusLine({ dataDir, pluginDir })
      assert.equal(installRes.changed, true)

      const settings = JSON.parse(await readFile(join(dataDir, "settings.json"), "utf8"))
      assert.ok(settings.statusLine.command.includes(join(pluginDir, "dist", "statusline", "index.js")))

      const report = await runDoctor({ pluginDir, dataDir })
      assert.equal(report.ok, true, formatDoctorReport(report))
      assert.match(formatDoctorReport(report), /All checks passed\./)
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })

  it("executes status-line script with representative stdin JSON under 5s with clean stdout", async () => {
    const dataDir = await mkdtemp(join(tmpdir(), "eco-agy-sl-exec-"))
    try {
      const store = new AgySessionStore({ dataDir, defaultRegion: "world-average" })
      await store.syncCalls("conv-sl-exec", [
        {
          callId: "conv-sl-exec:step:1",
          conversationId: "conv-sl-exec",
          stepIndex: 1,
          model: "gemini-4-hydrogen-medium",
          tokens: { inputTokens: 13632, outputTokens: 45, cachedTokens: 0 },
          measurementSource: "transcript",
        },
      ])

      const payload = JSON.stringify({
        cwd: "/tmp/project",
        session_id: "conv-sl-exec",
        conversation_id: "conv-sl-exec",
        model: {
          id: "gemini-4-hydrogen-medium",
          display_name: "Gemini 4 Hydrogen (Medium)",
          effort: "medium",
        },
        agent_state: "idle",
      })

      const start = Date.now()
      const child = execFileAsync(process.execPath, [resolve("dist/statusline/index.js")], {
        env: { ...process.env, ECO_INFRA_AGY_DATA_DIR: dataDir },
      })
      child.child.stdin?.end(payload)
      const { stdout, stderr } = await child
      const elapsedMs = Date.now() - start

      assert.equal(stderr, "")
      assert.ok(elapsedMs < 5000, `statusline took ${elapsedMs}ms`)
      assert.match(stdout.trim(), /^CO2e: .* g \(.* Wh\) \| 1 call$/)
    } finally {
      await rm(dataDir, { recursive: true, force: true })
    }
  })
})
