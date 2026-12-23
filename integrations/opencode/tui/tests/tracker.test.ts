import assert from "node:assert/strict"
import { describe, it } from "node:test"
import {
  OpenCodeSessionTracker,
  estimateSessionMessages,
  formatCallEstimate,
  formatEmissionsBadge,
  formatEmissionsBreakdown,
  formatModelIdentifier,
  normalizeOpenCodeTokens,
} from "../dist/index.js"

describe("normalizeOpenCodeTokens", () => {
  it("excludes cached tokens from inputTokens and merges reasoning into outputTokens", () => {
    const normalized = normalizeOpenCodeTokens({
      input: 1200,
      output: 350,
      reasoning: 80,
      cache: { read: 500, write: 100 },
    })

    assert.deepEqual(normalized, {
      inputTokens: 1200,
      outputTokens: 430,
      cachedTokens: 600,
    })
  })
})

describe("formatModelIdentifier", () => {
  it("prefixes providerId when model is not already namespaced", () => {
    assert.equal(formatModelIdentifier("gpt-4o-mini", "openai"), "openai/gpt-4o-mini")
    assert.equal(formatModelIdentifier("openai/gpt-4o-mini", "openai"), "openai/gpt-4o-mini")
    assert.equal(formatModelIdentifier("gpt-4o-mini"), "gpt-4o-mini")
  })
})

describe("OpenCodeSessionTracker", () => {
  it("records calls, deduplicates by callId, and formats summaries", () => {
    const tracker = new OpenCodeSessionTracker({ defaultRegion: "FI" })

    const first = tracker.recordCall({
      callId: "msg-1",
      sessionId: "sess-1",
      model: "gpt-4o-mini",
      providerId: "openai",
      tokens: {
        input: 1000,
        output: 500,
        reasoning: 100,
        cache: { read: 200 },
      },
    })

    assert.equal(first.tokens.input, 1000)
    assert.equal(first.tokens.output, 600)
    assert.equal(first.carbonIntensity.region, "FI")
    assert.ok(first.emissions.estimatedGramsCO2e >= 0)

    // Duplicate callId should be deduplicated in session summary
    tracker.recordCall({
      callId: "msg-1",
      sessionId: "sess-1",
      model: "gpt-4o-mini",
      providerId: "openai",
      tokens: { input: 1000, output: 500, reasoning: 100 },
    })

    const summary = tracker.getSessionSummary("sess-1")
    assert.equal(summary.callCount, 1)
    assert.equal(summary.deduplication.duplicatesSkipped, 1)
    assert.match(formatEmissionsBadge(summary), /^CO2e: .* \| 1 call$/)
    assert.match(formatCallEstimate(first), /^openai\/gpt-4o-mini: .* \(.*1600 tok\)$/)
  })
})

describe("estimateSessionMessages", () => {
  it("estimates and aggregates assistant messages for sidebar rendering", () => {
    const summary = estimateSessionMessages(
      [
        { id: "u-1", type: "user" },
        {
          id: "a-1",
          type: "assistant",
          model: { id: "gpt-4o-mini", providerID: "openai" },
          tokens: { input: 1000, output: 300, reasoning: 100, cache: { read: 500, write: 0 } },
        },
      ],
      { defaultRegion: "FI" },
    )

    assert.equal(summary.callCount, 1)
    assert.equal(summary.tokens.input, 1000)
    assert.equal(summary.tokens.output, 400)
    assert.match(formatEmissionsBreakdown(summary), /Estimated: .*Wh\)/)
    assert.match(formatEmissionsBreakdown(summary), /Calls: 1/)
  })
})
