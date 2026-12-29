import {
  aggregateEmissions,
  type EmissionsEstimateResult,
  type SessionAggregateResult,
} from "@eco-infra/light-llm-emissions-calculation-engine"

export interface ModelBreakdownEntry {
  model: string
  callCount: number
  inputTokens: number
  outputTokens: number
  totalTokens: number
  estimatedWh: number
  estimatedGramsCO2e: number
}

/**
 * Aggregates all session estimates via the shared calculation engine and computes
 * a deduplicated per-model breakdown.
 */
export function aggregateSessionCalls(estimates: readonly EmissionsEstimateResult[]): {
  summary: SessionAggregateResult
  byModel: Record<string, ModelBreakdownEntry>
} {
  const summary = aggregateEmissions(estimates)

  const seenCallIds = new Set<string>()
  const byModel: Record<string, ModelBreakdownEntry> = {}

  for (const estimate of estimates) {
    if (!estimate.callId) {
      continue
    }
    if (seenCallIds.has(estimate.callId)) {
      continue
    }
    seenCallIds.add(estimate.callId)

    const existing = byModel[estimate.model]
    if (existing) {
      existing.callCount += 1
      existing.inputTokens += estimate.tokens.input
      existing.outputTokens += estimate.tokens.output
      existing.totalTokens += estimate.tokens.total
      existing.estimatedWh += estimate.energy.estimatedWh
      existing.estimatedGramsCO2e += estimate.emissions.estimatedGramsCO2e
    } else {
      byModel[estimate.model] = {
        model: estimate.model,
        callCount: 1,
        inputTokens: estimate.tokens.input,
        outputTokens: estimate.tokens.output,
        totalTokens: estimate.tokens.total,
        estimatedWh: estimate.energy.estimatedWh,
        estimatedGramsCO2e: estimate.emissions.estimatedGramsCO2e,
      }
    }
  }

  return { summary, byModel }
}
