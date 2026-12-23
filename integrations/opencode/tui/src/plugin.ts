import type { Plugin } from "@opencode/plugin/tui"
import { formatCallEstimate } from "./formatter.js"
import { OpenCodeSessionTracker } from "./tracker.js"
import type {
  OpenCodeEmissionsPluginOptions,
  OpenCodeInferenceEvent,
  OpenCodeTuiPluginContext,
} from "./types.js"

/**
 * Resolves an `OpenCodeInferenceEvent` from a `session.step.ended` event
 * using `context.data.session.message.get` (with `context.ui.model.current` fallback).
 */
export function resolveStepEndedEvent(
  event: Parameters<Parameters<Plugin.Context["data"]["on"]>[1]>[0] & {
    readonly type: "session.step.ended"
  },
  context: OpenCodeTuiPluginContext,
  defaultRegion?: string,
): OpenCodeInferenceEvent | null {
  const { sessionID, assistantMessageID, tokens } = event.data
  if (!sessionID || !assistantMessageID || !tokens) {
    return null
  }

  const message = context.data.session.message.get(sessionID, assistantMessageID)
  if (message?.type === "assistant" && message.model) {
    return {
      callId: assistantMessageID,
      sessionId: sessionID,
      model: message.model.id,
      providerId: message.model.providerID,
      tokens,
      region: defaultRegion,
    }
  }

  const currentModel = context.ui?.model?.current()
  if (!currentModel) {
    return null
  }

  return {
    callId: assistantMessageID,
    sessionId: sessionID,
    model: currentModel.modelID,
    providerId: currentModel.providerID,
    tokens,
    region: defaultRegion,
  }
}

/**
 * Attaches the emissions tracker to an OpenCode TUI context and returns a cleanup function.
 */
export function attachOpenCodeEmissions(
  context: OpenCodeTuiPluginContext,
  tracker: OpenCodeSessionTracker,
  options: OpenCodeEmissionsPluginOptions = {},
): () => void {
  const stopStepListener = context.data.on("session.step.ended", (event) => {
    const parsed = resolveStepEndedEvent(event, context, options.region)
    if (!parsed) {
      return
    }

    const estimate = tracker.recordCall(parsed)
    const summary = tracker.getSessionSummary(parsed.sessionId)

    options.onUpdate?.(parsed.sessionId, summary, estimate)

    if (options.toastOnEstimate) {
      context.ui?.toast?.show({
        message: formatCallEstimate(estimate),
      })
    }
  })

  return () => {
    stopStepListener()
  }
}

/**
 * Creates an OpenCode V2 TUI plugin definition (`@opencode/plugin/tui`) that tracks
 * operational LLM emissions across session steps.
 */
export function createOpenCodeEmissionsPlugin(
  options: OpenCodeEmissionsPluginOptions = {},
): Plugin.Definition & { readonly tracker: OpenCodeSessionTracker } {
  const tracker = new OpenCodeSessionTracker({
    defaultRegion: options.region,
    estimateOptions: options.estimateOptions,
  })

  return {
    id: "eco-infra-emissions",
    tracker,
    setup(context) {
      return attachOpenCodeEmissions(context, tracker, options)
    },
  }
}

export default createOpenCodeEmissionsPlugin()
