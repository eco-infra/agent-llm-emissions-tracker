import type {
  EmissionsEstimateResult,
  SessionAggregateResult,
} from "@eco-infra/light-llm-emissions-calculation-engine"

function formatGrams(grams: number): string {
  if (grams < 0.01 && grams > 0) {
    return `${grams.toFixed(4)} g`
  }
  return `${grams.toFixed(2)} g`
}

function formatWh(wh: number): string {
  if (wh < 0.01 && wh > 0) {
    return `${wh.toFixed(4)} Wh`
  }
  return `${wh.toFixed(2)} Wh`
}

/**
 * Formats a session aggregate into a compact TUI status badge string.
 */
export function formatEmissionsBadge(summary: SessionAggregateResult): string {
  const co2 = formatGrams(summary.emissions.estimatedGramsCO2e)
  const wh = formatWh(summary.energy.estimatedWh)
  const callLabel = summary.callCount === 1 ? "call" : "calls"
  return `CO2e: ${co2} (${wh}) | ${summary.callCount} ${callLabel}`
}

/**
 * Formats a single inference call estimate for TUI notifications or logs.
 */
export function formatCallEstimate(estimate: EmissionsEstimateResult): string {
  const co2 = formatGrams(estimate.emissions.estimatedGramsCO2e)
  const wh = formatWh(estimate.energy.estimatedWh)
  return `${estimate.model}: ${co2} (${wh}, ${estimate.tokens.total} tok)`
}

/**
 * Formats a multi-line breakdown of session emissions for TUI toast/dialog details.
 */
export function formatEmissionsBreakdown(summary: SessionAggregateResult): string {
  const co2 = formatGrams(summary.emissions.estimatedGramsCO2e)
  const wh = formatWh(summary.energy.estimatedWh)
  const confidence = summary.modelResolution.confidence ?? "n/a"

  return [
    `Estimated: ${co2} (${wh})`,
    `Calls: ${summary.callCount}`,
    `Tokens: ${summary.tokens.input} in / ${summary.tokens.output} out`,
    `Confidence: ${confidence}`,
  ].join("\n")
}
