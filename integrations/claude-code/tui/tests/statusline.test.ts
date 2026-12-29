import assert from "node:assert/strict"
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import {
  ClaudeSessionStore,
  installStatusLine,
  renderStatusLineFromStdin,
  uninstallStatusLine,
} from "../dist/index.js"

test("renderStatusLineFromStdin formats persisted session emissions", async () => {
  const dir = await mkdtemp(join(tmpdir(), "claude-eco-status-"))
  try {
    const store = new ClaudeSessionStore({ dataDir: dir })
    await store.syncCalls("sess-sl", [
      {
        callId: "sess-sl:msg:1",
        sessionId: "sess-sl",
        model: "claude-sonnet-4-5-20250929",
        tokens: { inputTokens: 500, outputTokens: 250, cachedTokens: 0 },
        measurementSource: "transcript",
      },
    ])

    const output = await renderStatusLineFromStdin(
      JSON.stringify({ session_id: "sess-sl" }),
      { dataDir: dir },
    )

    assert.match(output, /^CO2e: \d+\.\d+ g \(\d+\.\d+ Wh\) \| 1 call$/)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test("installStatusLine preserves unrelated settings, backs up existing statusLine on --force, and uninstall restores", async () => {
  const dir = await mkdtemp(join(tmpdir(), "claude-eco-settings-"))
  try {
    const settingsPath = join(dir, "settings.json")
    await writeFile(
      settingsPath,
      JSON.stringify({
        theme: "dark",
        statusLine: { type: "command", command: "echo custom" },
      }),
      "utf8",
    )

    const blocked = await installStatusLine({ dataDir: dir, command: "node /tmp/sl.js" })
    assert.equal(blocked.changed, false)

    const forced = await installStatusLine({
      dataDir: dir,
      command: "node /tmp/sl.js",
      force: true,
    })
    assert.equal(forced.changed, true)

    const afterInstall = JSON.parse(await readFile(settingsPath, "utf8")) as Record<string, unknown>
    assert.equal(afterInstall.theme, "dark")
    assert.deepEqual(afterInstall.statusLine, {
      type: "command",
      command: "node /tmp/sl.js",
      padding: 0,
    })

    const uninstalled = await uninstallStatusLine({ dataDir: dir })
    assert.equal(uninstalled.changed, true)

    const afterUninstall = JSON.parse(await readFile(settingsPath, "utf8")) as Record<
      string,
      unknown
    >
    assert.deepEqual(afterUninstall.statusLine, { type: "command", command: "echo custom" })
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
