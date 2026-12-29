import assert from "node:assert/strict"
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import {
  ClaudeSessionStore,
  handlePostToolUse,
  handleSessionEnd,
  handleSessionStart,
  handleStop,
  parseHookInput,
} from "../dist/index.js"

test("parseHookInput handles valid and malformed JSON safely", () => {
  assert.equal(parseHookInput(""), null)
  assert.equal(parseHookInput("{bad"), null)
  const parsed = parseHookInput(
    JSON.stringify({
      session_id: "s-1",
      transcript_path: "/tmp/t.jsonl",
      hook_event_name: "PostToolUse",
      tool_name: "Bash",
    }),
  )
  assert.equal(parsed?.session_id, "s-1")
  assert.equal(parsed?.tool_name, "Bash")
})

test("lifecycle hooks initialize, sync transcript, and mark session completed", async () => {
  const dir = await mkdtemp(join(tmpdir(), "claude-eco-hooks-"))
  try {
    const transcriptPath = join(dir, "transcript.jsonl")
    await writeFile(
      transcriptPath,
      `${JSON.stringify({
        type: "assistant",
        message: {
          id: "msg_1",
          model: "claude-sonnet-4-5-20250929",
          usage: { input_tokens: 400, output_tokens: 150, cache_read_input_tokens: 1000 },
        },
      })}\n`,
      "utf8",
    )

    await handleSessionStart(
      { session_id: "s-hook-1", transcript_path: transcriptPath, cwd: dir },
      { dataDir: dir },
    )
    await handlePostToolUse(
      { session_id: "s-hook-1", transcript_path: transcriptPath, tool_name: "Read" },
      { dataDir: dir },
    )
    await handleStop(
      { session_id: "s-hook-1", transcript_path: transcriptPath },
      { dataDir: dir },
    )
    await handleSessionEnd(
      { session_id: "s-hook-1", transcript_path: transcriptPath, reason: "logout" },
      { dataDir: dir },
    )

    const store = new ClaudeSessionStore({ dataDir: dir })
    const record = await store.readSession("s-hook-1")
    assert.ok(record)
    assert.equal(record.status, "completed")
    assert.equal(record.terminationReason, "logout")
    assert.equal(record.summary.callCount, 1)
    assert.equal(record.summary.tokens.input, 400)
    assert.equal(record.summary.tokens.output, 150)

    const settingsRaw = await readFile(join(dir, "settings.json"), "utf8")
    const settings = JSON.parse(settingsRaw) as { statusLine?: { command?: string } }
    assert.ok(settings.statusLine?.command?.includes("statusline/index.js"))
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test("handleSessionStart preserves an existing custom statusLine", async () => {
  const dir = await mkdtemp(join(tmpdir(), "claude-eco-hooks-custom-sl-"))
  try {
    const customStatusLine = { type: "command", command: "echo custom" }
    await writeFile(
      join(dir, "settings.json"),
      JSON.stringify({ statusLine: customStatusLine }),
      "utf8",
    )

    await handleSessionStart({ session_id: "s-hook-custom", cwd: dir }, { dataDir: dir })

    const settingsRaw = await readFile(join(dir, "settings.json"), "utf8")
    const settings = JSON.parse(settingsRaw) as { statusLine?: unknown }
    assert.deepEqual(settings.statusLine, customStatusLine)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
