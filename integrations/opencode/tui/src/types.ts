import type {
  EmissionsEstimateResult,
  EstimateEmissionsOptions,
  ModelFamily,
  SessionAggregateResult,
} from "@eco-infra/light-llm-emissions-calculation-engine"
import type { Plugin } from "@opencode/plugin/tui"

/**
 * Token usage structure reported by OpenCode (`TokenUsageInfo`).
 */
export interface OpenCodeTokenUsage {
  input: number
  output: number
  reasoning?: number
  cache?: {
    read?: number
    write?: number
  }
}

/**
 * Normalized inference call event from OpenCode TUI.
 */
export interface OpenCodeInferenceEvent {
  callId: string
  sessionId: string
  model: string
  providerId?: string
  tokens: OpenCodeTokenUsage
  region?: string
  familyHint?: Exclude<ModelFamily, "unknown">
}

/**
 * Minimal structural subset of `@opencode/plugin/tui`'s `Plugin.Context`
 * required by the emissions tracker.
 */
export interface OpenCodeTuiPluginContext {
  readonly data: {
    readonly on: Plugin.Context["data"]["on"]
    readonly session: {
      readonly message: {
        get(
          sessionID: string,
          messageID: string,
        ):
          | {
              readonly type: string
              readonly model?: {
                readonly id: string
                readonly providerID: string
              }
            }
          | undefined
      }
    }
  }
  readonly ui?: {
    readonly toast?: {
      show(options: { readonly message: string }): void
    }
    readonly model?: {
      current():
        | {
            readonly providerID: string
            readonly modelID: string
          }
        | undefined
    }
  }
}

export interface OpenCodeEmissionsPluginOptions {
  /** Default grid region (ISO 3166-1 alpha-2 or registry key). Defaults to "world-average". */
  region?: string
  /** Show a TUI toast notification when an inference call estimate is recorded. */
  toastOnEstimate?: boolean
  /** Optional callback invoked whenever a session's emissions summary updates. */
  onUpdate?: (
    sessionId: string,
    summary: SessionAggregateResult,
    latest: EmissionsEstimateResult,
  ) => void
  /** Optional calculation engine registry overrides. */
  estimateOptions?: EstimateEmissionsOptions
}
