import { AgySessionStore, type AgySessionRecord } from "../tracking/session-store.js"
import { formatCompactSummary, formatDetailedReport } from "./formatter.js"

export interface SessionReportOptions {
  conversationId?: string
  compact?: boolean
  json?: boolean
  dataDir?: string
}

/**
 * Retrieves and formats an end-of-session (or live) emissions report.
 */
export async function getSessionReport(
  options: SessionReportOptions = {},
): Promise<{ record: AgySessionRecord | null; text: string }> {
  const store = new AgySessionStore({ dataDir: options.dataDir })
  const record = options.conversationId
    ? await store.readSession(options.conversationId)
    : await store.getLatestSession()

  if (!record) {
    return {
      record: null,
      text: options.conversationId
        ? `No emissions tracking record found for conversation "${options.conversationId}".`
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
