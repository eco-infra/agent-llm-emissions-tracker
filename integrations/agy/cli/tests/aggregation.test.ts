import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { aggregateSessionCalls, estimateInferenceCall } from "../dist/index.js"

describe("aggregateSessionCalls", () => {
  it("deduplicates repeated callIds and computes per-model breakdown across multiple models", () => {
    const call1 = estimateInferenceCall(
      {
        callId: "conv-1:step:1",
        conversationId: "conv-1",
        stepIndex: 1,
        model: "gemini-4-hydrogen-medium",
        tokens: { inputTokens: 2000, outputTokens: 500, cachedTokens: 0 },
        measurementSource: "transcript",
      },
      { region: "world-average" },
    )

    const call1Duplicate = estimateInferenceCall(
      {
        callId: "conv-1:step:1",
        conversationId: "conv-1",
        stepIndex: 1,
        model: "gemini-4-hydrogen-medium",
        tokens: { inputTokens: 2000, outputTokens: 500, cachedTokens: 0 },
        measurementSource: "transcript",
      },
      { region: "world-average" },
    )

    const call2 = estimateInferenceCall(
      {
        callId: "conv-1:step:4",
        conversationId: "conv-1",
        stepIndex: 4,
        model: "gemini-4-helium-high",
        tokens: { inputTokens: 1000, outputTokens: 200, cachedTokens: 500 },
        measurementSource: "transcript",
      },
      { region: "world-average" },
    )

    const { summary, byModel } = aggregateSessionCalls([call1, call1Duplicate, call2])

    assert.equal(summary.callCount, 2)
    assert.equal(summary.deduplication.duplicatesSkipped, 1)
    assert.equal(summary.tokens.input, 3000)
    assert.equal(summary.tokens.output, 700)
    assert.equal(Object.keys(byModel).length, 2)
    assert.equal(byModel["gemini-4-hydrogen-medium"]?.callCount, 1)
    assert.equal(byModel["gemini-4-helium-high"]?.callCount, 1)
  })
})
