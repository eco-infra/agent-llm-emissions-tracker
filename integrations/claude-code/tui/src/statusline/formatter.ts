import type { ClaudeEmissionsConfig } from "../config/defaults.js"
import type { ClaudeSessionRecord } from "../tracking/session-store.js"
import type { ClaudeStatusLineInput } from "./state-reader.js"

const ANSI = {
  reset: "\x1b[0m",
  dim: "\x1b[2m",
  cyan: "\x1b[36m",
}

export function formatGrams(grams: number): string {
  if (grams < 0.01 && grams > 0) {
    return `${grams.toFixed(4)} g`
  }
  return `${grams.toFixed(2)} g`
}

export function formatWh(wh: number): string {
  if (wh < 0.01 && wh > 0) {
    return `${wh.toFixed(4)} Wh`
  }
  return `${wh.toFixed(2)} Wh`
}

/**
 * Formats a live status-line string matching the Eco-Infra badge style:
 * `CO2e: 0.33 g (0.70 Wh) | 1 call`
 */
export function formatStatusLine(
  record: ClaudeSessionRecord | null,
  input: ClaudeStatusLineInput | null,
  config: ClaudeEmissionsConfig,
): string {
  if (!config.tracking.enabled) {
    return ""
  }

  const co2 = formatGrams(record?.summary.emissions.estimatedGramsCO2e ?? 0)
  const wh = formatWh(record?.summary.energy.estimatedWh ?? 0)
  const callCount = record?.summary.callCount ?? 0
  const callLabel = callCount === 1 ? "call" : "calls"

  const parts: string[] = []

  if (config.display.showEmissions && config.display.showEnergy) {
    parts.push(`CO2e: ${co2} (${wh})`)
  } else if (config.display.showEmissions) {
    parts.push(`CO2e: ${co2}`)
  } else if (config.display.showEnergy) {
    parts.push(`Energy: ${wh}`)
  }

  parts.push(`${callCount} ${callLabel}`)

  if (config.display.showTokens || config.display.mode === "detailed") {
    const inputTokens = record?.summary.tokens.input ?? 0
    const outputTokens = record?.summary.tokens.output ?? 0
    parts.push(`${inputTokens} in / ${outputTokens} out`)
  }

  if (config.display.showModel) {
    const modelName = input?.model?.display_name ?? input?.model?.id ?? record?.lastModel
    if (modelName) {
      parts.push(config.display.color ? `${ANSI.cyan}${modelName}${ANSI.reset}` : modelName)
    }
  }

  const sep = config.display.color ? ` ${ANSI.dim}|${ANSI.reset} ` : " | "
  return parts.join(sep)
}
