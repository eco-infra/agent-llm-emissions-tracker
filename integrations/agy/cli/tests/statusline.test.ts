import assert from "node:assert/strict"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, it } from "node:test"
import {
  AgySessionStore,
  DEFAULT_CONFIG,
  formatCompactSummary,
  formatDetailedReport,
  formatStatusLine,
  getSessionReport,
  parseStatusLineInput,
  renderStatusLineFromStdin,
} from "../dist/index.js"

describe("statusline input & formatting", () => {
  it("parses Antigravity snake_case statusLine stdin JSON", () => {
    const parsed = parseStatusLineInput(
      JSON.stringify({
        conversation_id: "conv-status-1",
        session_id: "conv-status-1",
        model: {
          id: "gemini-4-hydrogen-medium",
          display_name: "Gemini 4 Hydrogen (Medium)",
          effort: "medium",
        },
        agent_state: "idle",
      }),
    )

    assert.equal(parsed?.conversation_id, "conv-status-1")
    assert.equal(parsed?.model?.display_name, "Gemini 4 Hydrogen (Medium)")
    assert.equal(parseStatusLineInput("not-json"), null)
    assert.equal(parseStatusLineInput(""), null)
  })

  it("formats compact and detailed status lines without color and with session state", async () => {
    const dir = await mkdtemp(join(tmpdir(), "eco-agy-status-"))
    try {
      const store = new AgySessionStore({ dataDir: dir, defaultRegion: "FI" })
      const record = await store.syncCalls(
        "conv-status-1",
        [
          {
            callId: "conv-status-1:step:1",
            conversationId: "conv-status-1",
            stepIndex: 1,
            model: "gemini-4-hydrogen-medium",
            tokens: { inputTokens: 19200, outputTokens: 5620, cachedTokens: 1000 },
            measurementSource: "transcript",
          },
        ],
        { markCompleted: true },
      )

      const compact = formatStatusLine(
        record,
        { conversation_id: "conv-status-1", model: { display_name: "Gemini 4 Hydrogen" } },
        DEFAULT_CONFIG,
      )
      assert.match(compact, /^CO2e: .* g \(.* Wh\) \| 1 call$/)

      const rendered = await renderStatusLineFromStdin(
        JSON.stringify({ conversation_id: "conv-status-1" }),
        { dataDir: dir },
      )
      assert.match(rendered, /^CO2e: .* g \(.* Wh\) \| 1 call$/)

      assert.match(formatCompactSummary(record), /^CO2e: .* g \(.* Wh\) \| 1 call$/)

      const detailed = formatDetailedReport(record)
      assert.match(detailed, /Estimated: .*Wh\)/)
      assert.match(detailed, /Calls: 1/)
      assert.match(detailed, /Tokens: 19200 in \/ 5620 out/)
      assert.match(detailed, /Confidence: /)
      assert.match(detailed, /Region: FI/)

      const report = await getSessionReport({ conversationId: "conv-status-1", dataDir: dir })
      assert.ok(report.record)
      assert.match(report.text, /Estimated: .*Wh\)/)
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})
