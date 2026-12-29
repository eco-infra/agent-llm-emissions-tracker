import {
  estimateEmissions,
  type EmissionsEstimateResult,
  type EstimateEmissionsOptions,
  type ModelFamily,
} from "@eco-infra/light-llm-emissions-calculation-engine"
import type { ExtractedInferenceCall } from "./token-extractor.js"

export interface EstimateCallOptions {
  region?: string
  familyHint?: Exclude<ModelFamily, "unknown">
  estimateOptions?: EstimateEmissionsOptions
}

/**
 * Infers an optional model family hint for Antigravity model identifiers when not
 * explicitly present in the engine's model registry.
 */
export function inferAgyFamilyHint(model: string): Exclude<ModelFamily, "unknown"> | undefined {
  const lower = model.toLowerCase()
  if (
    lower.includes("helium") ||
    lower.includes("flash") ||
    /(?:^|[-_/])mini(?:$|[-_/])/.test(lower) ||
    lower.includes("haiku")
  ) {
    return "small"
  }
  if (lower.includes("hydrogen") || lower.includes("sonnet")) {
    return "mid"
  }
  if (
    lower.includes("neon") ||
    lower.includes("carbon") ||
    lower.includes("argon") ||
    lower.includes("opus") ||
    /(?:^|[-_/])pro(?:$|[-_/])/.test(lower)
  ) {
    return "frontier"
  }
  return undefined
}

/**
 * Delegates emissions estimation for an extracted Antigravity inference call
 * to `@eco-infra/light-llm-emissions-calculation-engine`.
 */
export function estimateInferenceCall(
  call: ExtractedInferenceCall,
  options: EstimateCallOptions = {},
): EmissionsEstimateResult {
  return estimateEmissions(
    {
      model: call.model,
      inputTokens: call.tokens.inputTokens,
      outputTokens: call.tokens.outputTokens,
      region: options.region ?? "world-average",
      callId: call.callId,
      familyHint: options.familyHint ?? inferAgyFamilyHint(call.model),
    },
    options.estimateOptions,
  )
}
