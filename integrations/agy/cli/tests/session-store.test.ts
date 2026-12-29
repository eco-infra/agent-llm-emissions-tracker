import assert from "node:assert/strict"
import { mkdtemp, readFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, it } from "node:test"
import { AgySessionStore, atomicWriteJson, getSessionFilePath } from "../dist/index.js"

describe("atomicWriteJson & AgySessionStore", () => {
  it("persists sessions atomically and prevents duplicate call inflation on reread", async () => {
    const dir = await mkdtemp(join(tmpdir(), "eco-agy-store-"))
    try {
      const store = new AgySessionStore({ dataDir: dir, defaultRegion: "US" })
      await store.initSession({
        conversationId: "conv-abc",
        modelName: "gemini-4-hydrogen-medium",
        cwd: "/tmp/project",
      })

      const calls = [
        {
          callId: "conv-abc:step:1",
          conversationId: "conv-abc",
          stepIndex: 1,
          model: "gemini-4-hydrogen-medium",
          tokens: { inputTokens: 1200, outputTokens: 300, cachedTokens: 400 },
          measurementSource: "transcript" as const,
        },
      ]

      const first = await store.syncCalls("conv-abc", calls)
      assert.equal(first.summary.callCount, 1)
      assert.equal(first.cachedTokensTotal, 400)

      // Rereading the same transcript must not inflate cumulative emissions
      const second = await store.syncCalls("conv-abc", calls, {
        markCompleted: true,
        terminationReason: "NO_TOOL_CALL",
      })
      assert.equal(second.summary.callCount, 1)
      assert.equal(second.cachedTokensTotal, 400)
      assert.equal(second.status, "completed")
      assert.equal(second.terminationReason, "NO_TOOL_CALL")
      assert.ok(second.completedAt)

      const raw = await readFile(getSessionFilePath("conv-abc", dir), "utf8")
      const parsed = JSON.parse(raw)
      assert.equal(parsed.conversationId, "conv-abc")
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  it("handles concurrent updates safely via file locking", async () => {
    const dir = await mkdtemp(join(tmpdir(), "eco-agy-concurrent-"))
    try {
      const store = new AgySessionStore({ dataDir: dir, defaultRegion: "world-average" })

      await Promise.all(
        Array.from({ length: 8 }, (_, idx) =>
          store.syncCalls("conv-parallel", [
            {
              callId: `conv-parallel:step:${idx + 1}`,
              conversationId: "conv-parallel",
              stepIndex: idx + 1,
              model: "gemini-4-helium-high",
              tokens: { inputTokens: 500, outputTokens: 100, cachedTokens: 0 },
              measurementSource: "transcript",
            },
          ]),
        ),
      )

      const record = await store.readSession("conv-parallel")
      assert.ok(record)
      assert.equal(record.summary.callCount, 8)
      assert.equal(record.summary.tokens.input, 4000)
      assert.equal(record.summary.tokens.output, 800)
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  it("writes valid JSON atomically", async () => {
    const dir = await mkdtemp(join(tmpdir(), "eco-agy-atomic-"))
    try {
      const target = join(dir, "nested", "data.json")
      await atomicWriteJson(target, { ok: true, count: 42 })
      const content = JSON.parse(await readFile(target, "utf8"))
      assert.deepEqual(content, { ok: true, count: 42 })
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})
