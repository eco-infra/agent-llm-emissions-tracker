import {
  aggregateEmissions,
  estimateEmissions,
  type EmissionsEstimateResult,
  type EstimateEmissionsOptions,
  type SessionAggregateResult,
} from "@eco-infra/light-llm-emissions-calculation-engine"
import type { OpenCodeInferenceEvent, OpenCodeTokenUsage } from "./types.js"

export interface NormalizedTokenCounts {
  inputTokens: number
  outputTokens: number
  cachedTokens: number
}

/**
 * Converts OpenCode token metrics to the calculation engine's Token & Boundary Contract:
 * - Cached input tokens (`cache.read`, `cache.write`) are excluded from `inputTokens`.
 * - Reasoning tokens (`reasoning`) are merged into `outputTokens`.
 */
export function normalizeOpenCodeTokens(tokens: OpenCodeTokenUsage): NormalizedTokenCounts {
  const inputTokens = Math.max(0, Math.trunc(tokens.input))
  const output = Math.max(0, Math.trunc(tokens.output))
  const reasoning = Math.max(0, Math.trunc(tokens.reasoning ?? 0))
  const cacheRead = Math.max(0, Math.trunc(tokens.cache?.read ?? 0))
  const cacheWrite = Math.max(0, Math.trunc(tokens.cache?.write ?? 0))

  return {
    inputTokens,
    outputTokens: output + reasoning,
    cachedTokens: cacheRead + cacheWrite,
  }
}

/**
 * Formats a model identifier, prefixing `providerId` when `model` is not already namespaced.
 */
export function formatModelIdentifier(model: string, providerId?: string): string {
  const trimmedModel = model.trim()
  if (trimmedModel.includes("/") || !providerId || providerId.trim().length === 0) {
    return trimmedModel
  }
  return `${providerId.trim()}/${trimmedModel}`
}

export interface OpenCodeSessionTrackerOptions {
  defaultRegion?: string
  estimateOptions?: EstimateEmissionsOptions
}

export interface OpenCodeSessionMessageLike {
  readonly id: string
  readonly type: string
  readonly model?: {
    readonly id: string
    readonly providerID: string
  }
  readonly tokens?: OpenCodeTokenUsage
}

/**
 * Estimates and aggregates operational emissions from a list of OpenCode session messages.
 */
export function estimateSessionMessages(
  messages: readonly OpenCodeSessionMessageLike[],
  options: OpenCodeSessionTrackerOptions = {},
): SessionAggregateResult {
  const estimates: EmissionsEstimateResult[] = []

  for (const message of messages) {
    if (message.type !== "assistant" || !message.tokens || !message.model) {
      continue
    }

    const normalized = normalizeOpenCodeTokens(message.tokens)
    const model = formatModelIdentifier(message.model.id, message.model.providerID)

    estimates.push(
      estimateEmissions(
        {
          model,
          inputTokens: normalized.inputTokens,
          outputTokens: normalized.outputTokens,
          region: options.defaultRegion,
          callId: message.id,
        },
        options.estimateOptions,
      ),
    )
  }

  return aggregateEmissions(estimates)
}

/**
 * Tracks per-session LLM emissions across OpenCode TUI inference calls.
 */
export class OpenCodeSessionTracker {
  private readonly sessions = new Map<string, EmissionsEstimateResult[]>()
  private readonly defaultRegion?: string
  private readonly estimateOptions: EstimateEmissionsOptions

  constructor(options: OpenCodeSessionTrackerOptions = {}) {
    this.defaultRegion = options.defaultRegion
    this.estimateOptions = options.estimateOptions ?? {}
  }

  recordCall(event: OpenCodeInferenceEvent): EmissionsEstimateResult {
    const normalized = normalizeOpenCodeTokens(event.tokens)
    const model = formatModelIdentifier(event.model, event.providerId)

    const estimate = estimateEmissions(
      {
        model,
        inputTokens: normalized.inputTokens,
        outputTokens: normalized.outputTokens,
        region: event.region ?? this.defaultRegion,
        callId: event.callId,
        familyHint: event.familyHint,
      },
      this.estimateOptions,
    )

    const existing = this.sessions.get(event.sessionId)
    if (existing) {
      existing.push(estimate)
    } else {
      this.sessions.set(event.sessionId, [estimate])
    }

    return estimate
  }

  getSessionSummary(sessionId: string): SessionAggregateResult {
    const estimates = this.sessions.get(sessionId) ?? []
    return aggregateEmissions(estimates)
  }

  getAllSessionsSummary(): SessionAggregateResult {
    const allEstimates: EmissionsEstimateResult[] = []
    for (const estimates of this.sessions.values()) {
      allEstimates.push(...estimates)
    }
    return aggregateEmissions(allEstimates)
  }

  clearSession(sessionId: string): void {
    this.sessions.delete(sessionId)
  }
}
