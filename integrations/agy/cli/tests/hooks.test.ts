import assert from "node:assert/strict"
import { execFile } from "node:child_process"
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { describe, it } from "node:test"
import { promisify } from "node:util"
import {
  AgySessionStore,
  DEFAULT_CONFIG,
  handlePostInvocation,
  handlePreInvocation,
  handleSessionStart,
  handleStop,
  installStatusLine,
  parseHookInput,
  uninstallStatusLine,
  validateConfig,
} from "../dist/index.js"

const execFileAsync = promisify(execFile)

describe("configuration validation", () => {
  it("fills missing or invalid fields with defaults", () => {
    assert.deepEqual(validateConfig(null), DEFAULT_CONFIG)
    assert.deepEqual(validateConfig({ region: "  ", display: { mode: "invalid" } }), DEFAULT_CONFIG)

    const custom = validateConfig({
      region: "FI",
      display: { mode: "detailed", color: false },
      tracking: { enabled: false },
    })
    assert.equal(custom.region, "FI")
    assert.equal(custom.display.mode, "detailed")
    assert.equal(custom.display.color, false)
    assert.equal(custom.display.showEnergy, true)
    assert.equal(custom.tracking.enabled, false)
    assert.equal(custom.tracking.persistSessions, true)
  })
})

describe("hook input parsing & lifecycle handlers", () => {
  it("handles malformed payloads safely", () => {
    assert.equal(parseHookInput(""), null)
    assert.equal(parseHookInput("{bad json"), null)
    assert.equal(parseHookInput("[]"), null)

    const valid = parseHookInput(
      JSON.stringify({
        conversationId: "conv-hook-1",
        transcriptPath: "/tmp/transcript.jsonl",
        modelName: "gemini-4-hydrogen-medium",
        hookEventName: "PostInvocation",
      }),
    )
    assert.equal(valid?.conversationId, "conv-hook-1")
    assert.equal(valid?.hookEventName, "PostInvocation")
  })

  it("runs SessionStart -> PreInvocation -> PostInvocation -> Stop and persists final report", async () => {
    const dir = await mkdtemp(join(tmpdir(), "eco-agy-hooks-"))
    try {
      const transcriptPath = join(dir, "transcript.jsonl")
      await writeFile(
        transcriptPath,
        [
          JSON.stringify({
            step_index: 1,
            source: "MODEL",
            type: "PLANNER_RESPONSE",
            status: "DONE",
            created_at: "2026-12-29T05:34:00Z",
            model: "gemini-4-hydrogen-medium",
            input_tokens: 4000,
            cache_read_tokens: 1000,
            output_tokens: 600,
          }),
        ].join("\n"),
        "utf8",
      )

      const basePayload = {
        conversationId: "conv-lifecycle-1",
        transcriptPath,
        modelName: "gemini-4-hydrogen-medium",
        cwd: dir,
      }

      const startRes = await handleSessionStart(basePayload, { dataDir: dir })
      assert.deepEqual(startRes, {})

      const preRes = await handlePreInvocation(basePayload, { dataDir: dir })
      assert.deepEqual(preRes, { injectSteps: [], terminationBehavior: "" })

      const postRes = await handlePostInvocation(basePayload, { dataDir: dir })
      assert.deepEqual(postRes, { injectSteps: [], terminationBehavior: "" })

      const stopRes = await handleStop(
        { ...basePayload, terminationReason: "NO_TOOL_CALL" },
        { dataDir: dir },
      )
      assert.deepEqual(stopRes, { decision: "allow" })

      const store = new AgySessionStore({ dataDir: dir })
      const record = await store.readSession("conv-lifecycle-1")
      assert.ok(record)
      assert.equal(record.status, "completed")
      assert.equal(record.terminationReason, "NO_TOOL_CALL")
      assert.equal(record.summary.callCount, 1)
      assert.equal(record.summary.tokens.input, 4000)
      assert.equal(record.summary.tokens.output, 600)
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  it("emits strictly valid JSON on stdout when invoked as hook subprocesses, even on malformed stdin", async () => {
    const dir = await mkdtemp(join(tmpdir(), "eco-agy-subproc-"))
    try {
      const hookScripts = [
        { path: resolve("dist/hooks/session-start.js"), expected: {} },
        {
          path: resolve("dist/hooks/pre-invocation.js"),
          expected: { injectSteps: [], terminationBehavior: "" },
        },
        {
          path: resolve("dist/hooks/post-invocation.js"),
          expected: { injectSteps: [], terminationBehavior: "" },
        },
        { path: resolve("dist/hooks/stop.js"), expected: { decision: "allow" } },
      ]

      for (const hook of hookScripts) {
        const child = execFileAsync(process.execPath, [hook.path], {
          env: { ...process.env, ECO_INFRA_AGY_DATA_DIR: dir },
        })
        child.child.stdin?.end("<<<malformed-json>>>")
        const { stdout } = await child
        assert.deepEqual(JSON.parse(stdout), hook.expected)
      }
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})

describe("settings.json statusLine installer", () => {
  it("preserves unrelated settings, refuses overwrite without force, and restores backups on uninstall", async () => {
    const dir = await mkdtemp(join(tmpdir(), "eco-agy-settings-"))
    try {
      const settingsPath = join(dir, "settings.json")
      await writeFile(
        settingsPath,
        JSON.stringify({
          theme: "dark",
          statusLine: { type: "command", command: "/usr/local/bin/custom-statusline" },
        }),
        "utf8",
      )

      const blocked = await installStatusLine({ dataDir: dir, command: "node /tmp/eco.js" })
      assert.equal(blocked.changed, false)

      const forced = await installStatusLine({
        dataDir: dir,
        command: "node /tmp/eco.js",
        force: true,
      })
      assert.equal(forced.changed, true)

      const afterInstall = JSON.parse(await readFile(settingsPath, "utf8"))
      assert.equal(afterInstall.theme, "dark")
      assert.equal(afterInstall.statusLine.command, "node /tmp/eco.js")

      const uninstalled = await uninstallStatusLine({ dataDir: dir })
      assert.equal(uninstalled.changed, true)

      const afterUninstall = JSON.parse(await readFile(settingsPath, "utf8"))
      assert.equal(afterUninstall.theme, "dark")
      assert.equal(afterUninstall.statusLine.command, "/usr/local/bin/custom-statusline")
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})
