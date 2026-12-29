import assert from "node:assert/strict"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import { ClaudeSessionStore, type ExtractedInferenceCall } from "../dist/index.js"

test("ClaudeSessionStore persists, deduplicates, and updates superseded streaming calls", async () => {
  const dir = await mkdtemp(join(tmpdir(), "claude-eco-store-"))
  try {
    const store = new ClaudeSessionStore({ dataDir: dir, defaultRegion: "world-average" })
    await store.initSession({ sessionId: "sess-abc", cwd: "/tmp/project" })

    const partialCall: ExtractedInferenceCall = {
      callId: "sess-abc:msg:m1",
      sessionId: "sess-abc",
      model: "claude-sonnet-4-5-20250929",
      tokens: { inputTokens: 100, outputTokens: 10, cachedTokens: 0 },
      measurementSource: "transcript",
    }

    const r1 = await store.syncCalls("sess-abc", [partialCall])
    assert.equal(r1.summary.callCount, 1)
    assert.equal(r1.summary.tokens.output, 10)

    const finalCall: ExtractedInferenceCall = {
      ...partialCall,
      tokens: { inputTokens: 100, outputTokens: 120, cachedTokens: 0 },
    }
    const r2 = await store.syncCalls("sess-abc", [finalCall], {
      markCompleted: true,
      terminationReason: "prompt_input_exit",
    })

    assert.equal(r2.summary.callCount, 1)
    assert.equal(r2.summary.tokens.output, 120)
    assert.equal(r2.status, "completed")
    assert.equal(r2.terminationReason, "prompt_input_exit")
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
