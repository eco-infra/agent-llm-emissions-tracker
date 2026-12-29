import assert from "node:assert/strict"
import test from "node:test"
import {
  extractCallsFromTranscriptContent,
  normalizeClaudeTranscriptTokens,
  parseTranscriptLine,
} from "../dist/index.js"

test("normalizeClaudeTranscriptTokens excludes cache tokens and merges reasoning", () => {
  const normalized = normalizeClaudeTranscriptTokens({
    input_tokens: 150,
    output_tokens: 80,
    cache_read_input_tokens: 12000,
    cache_creation_input_tokens: 500,
    thinking_tokens: 20,
  })

  assert.deepEqual(normalized, {
    inputTokens: 150,
    outputTokens: 100,
    cachedTokens: 12500,
  })
})

test("parseTranscriptLine extracts assistant message.usage and ignores user/system lines", () => {
  const userLine = JSON.stringify({
    type: "user",
    message: { role: "user", content: "hello" },
  })
  assert.equal(parseTranscriptLine(userLine, "sess-1", 0), null)

  const assistantLine = JSON.stringify({
    type: "assistant",
    timestamp: "2026-12-29T06:00:00Z",
    requestId: "req_123",
    message: {
      id: "msg_abc",
      model: "claude-sonnet-4-5-20250929",
      role: "assistant",
      usage: {
        input_tokens: 200,
        output_tokens: 120,
        cache_read_input_tokens: 4000,
        cache_creation_input_tokens: 300,
      },
    },
  })

  const call = parseTranscriptLine(assistantLine, "sess-1", 1)
  assert.ok(call)
  assert.equal(call.callId, "sess-1:msg:msg_abc")
  assert.equal(call.model, "claude-sonnet-4-5-20250929")
  assert.deepEqual(call.tokens, {
    inputTokens: 200,
    outputTokens: 120,
    cachedTokens: 4300,
  })
})

test("extractCallsFromTranscriptContent deduplicates streaming entries by message.id keeping latest", () => {
  const jsonl = [
    JSON.stringify({
      type: "assistant",
      message: {
        id: "msg_stream_1",
        model: "claude-sonnet-4-5-20250929",
        usage: { input_tokens: 100, output_tokens: 5 },
      },
    }),
    JSON.stringify({
      type: "assistant",
      message: {
        id: "msg_stream_1",
        model: "claude-sonnet-4-5-20250929",
        usage: { input_tokens: 100, output_tokens: 95 },
      },
    }),
    JSON.stringify({
      type: "assistant",
      usage: { input_tokens: 50, output_tokens: 30 },
      model: "claude-3-5-haiku-20241022",
      uuid: "uuid-2",
    }),
  ].join("\n")

  const calls = extractCallsFromTranscriptContent(jsonl, "sess-2")
  assert.equal(calls.length, 2)
  assert.equal(calls[0]?.callId, "sess-2:msg:msg_stream_1")
  assert.equal(calls[0]?.tokens.outputTokens, 95)
  assert.equal(calls[1]?.callId, "sess-2:uuid:uuid-2")
})
