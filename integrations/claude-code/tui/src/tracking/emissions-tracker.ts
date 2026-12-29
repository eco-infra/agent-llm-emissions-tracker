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
 * Infers an optional model family hint for Claude model identifiers when not
 * explicitly present in the engine's model registry.
 */
export function inferClaudeFamilyHint(model: string): Exclude<ModelFamily, "unknown"> | undefined {
  const lower = model.toLowerCase()
  if (lower.includes("haiku")) {
    return "small"
  }
  if (lower.includes("sonnet")) {
    return "mid"
  }
  if (lower.includes("opus")) {
    return "frontier"
  }
  return undefined
}

/**
 * Delegates emissions estimation for an extracted Claude Code inference call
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
      familyHint: options.familyHint ?? inferClaudeFamilyHint(call.model),
    },
    options.estimateOptions,
  )
}
