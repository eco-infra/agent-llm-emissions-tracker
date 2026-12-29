import assert from "node:assert/strict"
import test from "node:test"
import { estimateInferenceCall, inferClaudeFamilyHint } from "../dist/index.js"

test("inferClaudeFamilyHint maps haiku/sonnet/opus families", () => {
  assert.equal(inferClaudeFamilyHint("claude-3-5-haiku-20241022"), "small")
  assert.equal(inferClaudeFamilyHint("claude-sonnet-4-5-20250929"), "mid")
  assert.equal(inferClaudeFamilyHint("claude-opus-4-1-20250805"), "frontier")
  assert.equal(inferClaudeFamilyHint("custom-unknown-model"), undefined)
})

test("estimateInferenceCall delegates to shared calculation engine", () => {
  const estimate = estimateInferenceCall({
    callId: "sess-1:msg:m1",
    sessionId: "sess-1",
    model: "claude-sonnet-4-5-20250929",
    tokens: {
      inputTokens: 1000,
      outputTokens: 500,
      cachedTokens: 2000,
    },
    measurementSource: "transcript",
  })

  assert.equal(estimate.callId, "sess-1:msg:m1")
  assert.equal(estimate.tokens.input, 1000)
  assert.equal(estimate.tokens.output, 500)
  assert.ok(estimate.energy.estimatedWh > 0)
  assert.ok(estimate.emissions.estimatedGramsCO2e > 0)
})
