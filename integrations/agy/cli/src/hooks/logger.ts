import { appendFile, mkdir } from "node:fs/promises"
import { dirname } from "node:path"
import { getHookLogPath } from "../utils/paths.js"

export interface HookDiagnosticEntry {
  timestamp: string
  event: string
  conversationId?: string
  transcriptAvailable: boolean
  extractedCalls?: number
  emissionsCalculated?: boolean
  statePersisted?: boolean
  error?: string
}

/**
 * Appends a structured diagnostic line to `~/.gemini/antigravity-cli/eco-infra-emissions/hooks.log`
 * (and optionally `stderr` when `ECO_INFRA_AGY_DEBUG=1`). Never writes to `stdout`.
 */
export async function logHookDiagnostic(
  entry: Omit<HookDiagnosticEntry, "timestamp">,
  dataDir?: string,
): Promise<void> {
  const full: HookDiagnosticEntry = {
    timestamp: new Date().toISOString(),
    ...entry,
  }
  const line = `${JSON.stringify(full)}\n`

  if (process.env.ECO_INFRA_AGY_DEBUG === "1") {
    process.stderr.write(`[eco-infra-emissions] ${line}`)
  }

  try {
    const logPath = getHookLogPath(dataDir)
    await mkdir(dirname(logPath), { recursive: true })
    await appendFile(logPath, line, "utf8")
  } catch {
    // Diagnostic logging must never break hook execution.
  }
}
