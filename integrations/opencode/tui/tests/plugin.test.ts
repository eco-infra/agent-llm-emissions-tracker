import assert from "node:assert/strict"
import { describe, it } from "node:test"
import {
  OpenCodeSessionTracker,
  attachOpenCodeEmissions,
  createOpenCodeEmissionsPlugin,
  type OpenCodeTuiPluginContext,
} from "../dist/index.js"

describe("attachOpenCodeEmissions & createOpenCodeEmissionsPlugin", () => {
  it("subscribes to session.step.ended, resolves assistant model, updates tracker, and shows toast", () => {
    const listeners = new Map<string, Array<(event: any) => void>>()
    const toasts: string[] = []
    const updates: string[] = []

    const mockContext: OpenCodeTuiPluginContext = {
      data: {
        on(eventName, callback) {
          const list = listeners.get(eventName) ?? []
          list.push(callback)
          listeners.set(eventName, list)
          return () => {
            const current = listeners.get(eventName) ?? []
            listeners.set(
              eventName,
              current.filter((fn) => fn !== callback),
            )
          }
        },
        session: {
          message: {
            get(_sessionID, messageID) {
              if (messageID === "msg-1") {
                return {
                  type: "assistant",
                  model: {
                    id: "gpt-4o-mini",
                    providerID: "openai",
                  },
                }
              }
              return undefined
            },
          },
        },
      },
      ui: {
        toast: {
          show({ message }) {
            toasts.push(message)
          },
        },
      },
    }

    const tracker = new OpenCodeSessionTracker({ defaultRegion: "US" })
    const cleanup = attachOpenCodeEmissions(mockContext, tracker, {
      region: "US",
      toastOnEstimate: true,
      onUpdate(sessionId, summary) {
        updates.push(`${sessionId}:${summary.callCount}`)
      },
    })

    const handlers = listeners.get("session.step.ended") ?? []
    assert.equal(handlers.length, 1)

    handlers[0]?.({
      id: "evt-1",
      created: 1700000001,
      type: "session.step.ended",
      durable: { aggregateID: "session-abc", seq: 1, version: 1 },
      data: {
        sessionID: "session-abc",
        assistantMessageID: "msg-1",
        finish: "stop",
        cost: 0.001,
        tokens: {
          input: 500,
          output: 200,
          reasoning: 50,
          cache: { read: 100, write: 0 },
        },
      },
    })

    assert.deepEqual(updates, ["session-abc:1"])
    assert.equal(toasts.length, 1)
    assert.equal(tracker.getSessionSummary("session-abc").callCount, 1)
    assert.equal(tracker.getSessionSummary("session-abc").tokens.output, 250)

    cleanup()
    assert.equal((listeners.get("session.step.ended") ?? []).length, 0)

    const plugin = createOpenCodeEmissionsPlugin({ region: "US" })
    assert.equal(plugin.id, "eco-infra-emissions")
  })
})
