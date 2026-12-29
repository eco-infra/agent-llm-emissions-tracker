import assert from "node:assert/strict"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, it } from "node:test"
import {
  buildStableCallId,
  extractCallsFromTranscriptContent,
  extractCallsFromTranscriptFile,
  normalizeAgyTranscriptTokens,
} from "../dist/index.js"

describe("normalizeAgyTranscriptTokens", () => {
  it("excludes cached tokens from inputTokens and merges reasoning/thinking tokens into outputTokens", () => {
    const normalized = normalizeAgyTranscriptTokens({
      input_tokens: 4976,
      output_tokens: 277,
      cache_read_tokens: 18173,
      cache_write_tokens: 250,
      reasoning_tokens: 120,
    })

    assert.deepEqual(normalized, {
      inputTokens: 4976,
      outputTokens: 397,
      cachedTokens: 18423,
    })
  })

  it("supports thinking_tokens and cache_creation_input_tokens without double-counting", () => {
    const normalized = normalizeAgyTranscriptTokens({
      input_tokens: 1000,
      output_tokens: 200,
      thinking_tokens: 50,
      cache_creation_input_tokens: 300,
      cache_read_tokens: 400,
    })

    assert.deepEqual(normalized, {
      inputTokens: 1000,
      outputTokens: 250,
      cachedTokens: 700,
    })
  })
})

describe("extractCallsFromTranscriptContent", () => {
  it("extracts completed MODEL / PLANNER_RESPONSE steps from real Antigravity transcript.jsonl format", () => {
    const fixture = [
      JSON.stringify({
        step_index: 0,
        source: "USER_EXPLICIT",
        type: "USER_INPUT",
        status: "DONE",
        created_at: "2026-12-29T05:33:55Z",
        content: "Hello",
      }),
      JSON.stringify({
        step_index: 1,
        source: "MODEL",
        type: "PLANNER_RESPONSE",
        status: "DONE",
        created_at: "2026-12-29T05:33:56Z",
        model: "gemini-4-hydrogen-medium",
        input_tokens: 18172,
        cache_read_tokens: 0,
        output_tokens: 441,
      }),
      JSON.stringify({
        step_index: 2,
        source: "MODEL",
        type: "GENERIC",
        status: "DONE",
        exit_code: 0,
      }),
      JSON.stringify({
        step_index: 3,
        source: "MODEL",
        type: "PLANNER_RESPONSE",
        status: "RUNNING",
        model: "gemini-4-hydrogen-medium",
        input_tokens: 999,
        output_tokens: 10,
      }),
      JSON.stringify({
        step_index: 4,
        source: "MODEL",
        type: "PLANNER_RESPONSE",
        status: "DONE",
        created_at: "2026-12-29T05:34:00Z",
        model: "gemini-4-helium-high",
        input_tokens: 4976,
        cache_read_tokens: 18173,
        output_tokens: 277,
      }),
      "not-valid-json",
    ].join("\n")

    const calls = extractCallsFromTranscriptContent(fixture, "conv-123")
    assert.equal(calls.length, 2)

    assert.equal(calls[0]?.callId, "conv-123:step:1")
    assert.equal(calls[0]?.model, "gemini-4-hydrogen-medium")
    assert.deepEqual(calls[0]?.tokens, {
      inputTokens: 18172,
      outputTokens: 441,
      cachedTokens: 0,
    })

    assert.equal(calls[1]?.callId, "conv-123:step:4")
    assert.equal(calls[1]?.model, "gemini-4-helium-high")
    assert.deepEqual(calls[1]?.tokens, {
      inputTokens: 4976,
      outputTokens: 277,
      cachedTokens: 18173,
    })
  })

  it("returns empty array when transcript file is missing", async () => {
    const dir = await mkdtemp(join(tmpdir(), "eco-agy-missing-"))
    try {
      const calls = await extractCallsFromTranscriptFile(join(dir, "missing.jsonl"), "conv-missing")
      assert.deepEqual(calls, [])
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  it("builds deterministic fallback callId when step_index is absent", () => {
    assert.equal(
      buildStableCallId("conv-1", undefined, "2026-12-29T05:33:55Z", 7),
      "conv-1:line:7:2026-12-29T05:33:55Z",
    )
  })
})
