import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { estimateInferenceCall, inferAgyFamilyHint } from "../dist/index.js"

describe("inferAgyFamilyHint", () => {
  it("maps Antigravity model names to engine family hints", () => {
    assert.equal(inferAgyFamilyHint("gemini-4-helium-medium"), "small")
    assert.equal(inferAgyFamilyHint("gemini-4-hydrogen-medium"), "mid")
    assert.equal(inferAgyFamilyHint("gemini-4-neon-high"), "frontier")
    assert.equal(inferAgyFamilyHint("gemini-4-carbon-high"), "frontier")
    assert.equal(inferAgyFamilyHint("custom-local-model"), undefined)
  })
})

describe("estimateInferenceCall", () => {
  it("delegates estimation to the shared calculation engine with region and callId", () => {
    const estimate = estimateInferenceCall(
      {
        callId: "conv-1:step:1",
        conversationId: "conv-1",
        stepIndex: 1,
        model: "gemini-4-hydrogen-medium",
        tokens: {
          inputTokens: 10000,
          outputTokens: 1500,
          cachedTokens: 5000,
        },
        measurementSource: "transcript",
      },
      { region: "FI" },
    )

    assert.equal(estimate.callId, "conv-1:step:1")
    assert.equal(estimate.tokens.input, 10000)
    assert.equal(estimate.tokens.output, 1500)
    assert.equal(estimate.tokens.total, 11500)
    assert.equal(estimate.carbonIntensity.region, "FI")
    assert.ok(estimate.energy.estimatedWh > 0)
    assert.ok(estimate.emissions.estimatedGramsCO2e > 0)
  })
})
