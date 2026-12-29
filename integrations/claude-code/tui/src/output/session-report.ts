import { ClaudeSessionStore, type ClaudeSessionRecord } from "../tracking/session-store.js"
import { formatCompactSummary, formatDetailedReport } from "./formatter.js"

export interface SessionReportOptions {
  sessionId?: string
  compact?: boolean
  json?: boolean
  dataDir?: string
}

/**
 * Retrieves and formats an end-of-session (or live) emissions report.
 */
export async function getSessionReport(
  options: SessionReportOptions = {},
): Promise<{ record: ClaudeSessionRecord | null; text: string }> {
  const store = new ClaudeSessionStore({ dataDir: options.dataDir })
  const record = options.sessionId
    ? await store.readSession(options.sessionId)
    : await store.getLatestSession()

  if (!record) {
    return {
      record: null,
      text: options.sessionId
        ? `No emissions tracking record found for session "${options.sessionId}".`
        : "No emissions tracking sessions found.",
    }
  }

  if (options.json) {
    return {
      record,
      text: JSON.stringify(record, null, 2),
    }
  }

  return {
    record,
    text: options.compact ? formatCompactSummary(record) : formatDetailedReport(record),
  }
}
