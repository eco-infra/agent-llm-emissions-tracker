import { formatGrams, formatWh } from "../statusline/formatter.js"
import type { ClaudeSessionRecord } from "../tracking/session-store.js"

/**
 * Formats a compact one-line emissions summary matching OpenCode's `formatEmissionsBadge`.
 */
export function formatCompactSummary(record: ClaudeSessionRecord): string {
  const co2 = formatGrams(record.summary.emissions.estimatedGramsCO2e)
  const wh = formatWh(record.summary.energy.estimatedWh)
  const callLabel = record.summary.callCount === 1 ? "call" : "calls"
  return `CO2e: ${co2} (${wh}) | ${record.summary.callCount} ${callLabel}`
}

/**
 * Formats a clean multi-line breakdown matching OpenCode's `formatEmissionsBreakdown`.
 */
export function formatDetailedReport(record: ClaudeSessionRecord): string {
  const co2 = formatGrams(record.summary.emissions.estimatedGramsCO2e)
  const wh = formatWh(record.summary.energy.estimatedWh)
  const confidence = record.summary.modelResolution.confidence ?? "n/a"

  const lines = [
    `Estimated: ${co2} (${wh})`,
    `Calls: ${record.summary.callCount}`,
    `Tokens: ${record.summary.tokens.input} in / ${record.summary.tokens.output} out`,
    `Confidence: ${confidence}`,
    `Region: ${record.region}`,
  ]

  const models = Object.keys(record.byModel)
  if (models.length > 1) {
    for (const model of models) {
      const entry = record.byModel[model]!
      const callLabel = entry.callCount === 1 ? "call" : "calls"
      lines.push(
        `${entry.model}: ${formatGrams(entry.estimatedGramsCO2e)} (${formatWh(entry.estimatedWh)}, ${entry.callCount} ${callLabel})`,
      )
    }
  }

  return lines.join("\n")
}
