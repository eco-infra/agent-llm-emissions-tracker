import { loadConfig } from "../config/schema.js"
import { ClaudeSessionStore } from "../tracking/session-store.js"
import { extractCallsFromTranscriptFile } from "../tracking/token-extractor.js"
import { logHookDiagnostic } from "./logger.js"

export interface ClaudeHookInput {
  session_id?: string
  transcript_path?: string
  cwd?: string
  permission_mode?: string
  hook_event_name?: string
  source?: string
  reason?: string
  tool_name?: string
  tool_use_id?: string
  model?: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

/**
 * Safely parses a Claude Code hook JSON payload from raw stdin text.
 * Returns `null` on empty or malformed input without throwing.
 */
export function parseHookInput(raw: string): ClaudeHookInput | null {
  const trimmed = raw.trim()
  if (trimmed.length === 0) {
    return null
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(trimmed)
  } catch {
    return null
  }

  if (!isRecord(parsed)) {
    return null
  }

  return {
    session_id: typeof parsed.session_id === "string" ? parsed.session_id : undefined,
    transcript_path:
      typeof parsed.transcript_path === "string" ? parsed.transcript_path : undefined,
    cwd: typeof parsed.cwd === "string" ? parsed.cwd : undefined,
    permission_mode:
      typeof parsed.permission_mode === "string" ? parsed.permission_mode : undefined,
    hook_event_name:
      typeof parsed.hook_event_name === "string" ? parsed.hook_event_name : undefined,
    source: typeof parsed.source === "string" ? parsed.source : undefined,
    reason: typeof parsed.reason === "string" ? parsed.reason : undefined,
    tool_name: typeof parsed.tool_name === "string" ? parsed.tool_name : undefined,
    tool_use_id: typeof parsed.tool_use_id === "string" ? parsed.tool_use_id : undefined,
    model: typeof parsed.model === "string" ? parsed.model : undefined,
  }
}

/**
 * Reads all data from `process.stdin` as UTF-8.
 */
export async function readStdin(): Promise<string> {
  const chunks: Buffer[] = []
  for await (const chunk of process.stdin) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk)
  }
  return Buffer.concat(chunks).toString("utf8")
}

/**
 * Synchronizes transcript calls into the session store if tracking & persistence are enabled.
 */
export async function syncTranscriptFromHook(
  input: ClaudeHookInput,
  options: { eventName?: string; markCompleted?: boolean; dataDir?: string } = {},
): Promise<void> {
  const event = options.eventName ?? input.hook_event_name ?? "unknown"
  const transcriptAvailable = Boolean(input.transcript_path)

  if (!input.session_id) {
    await logHookDiagnostic(
      {
        event,
        transcriptAvailable,
        extractedCalls: 0,
        emissionsCalculated: false,
        statePersisted: false,
        error: "missing session_id",
      },
      options.dataDir,
    )
    return
  }

  const config = await loadConfig()
  if (!config.tracking.enabled || !config.tracking.persistSessions) {
    await logHookDiagnostic(
      {
        event,
        sessionId: input.session_id,
        transcriptAvailable,
        extractedCalls: 0,
        emissionsCalculated: false,
        statePersisted: false,
      },
      options.dataDir,
    )
    return
  }

  const store = new ClaudeSessionStore({
    dataDir: options.dataDir,
    defaultRegion: config.region,
  })

  const calls = input.transcript_path
    ? await extractCallsFromTranscriptFile(input.transcript_path, input.session_id)
    : []

  const record = await store.syncCalls(input.session_id, calls, {
    region: config.region,
    modelName: input.model,
    transcriptPath: input.transcript_path,
    cwd: input.cwd,
    markCompleted: options.markCompleted,
    terminationReason: input.reason,
  })

  await logHookDiagnostic(
    {
      event,
      sessionId: input.session_id,
      transcriptAvailable,
      extractedCalls: calls.length,
      emissionsCalculated: record.summary.callCount > 0,
      statePersisted: true,
    },
    options.dataDir,
  )
}

/**
 * Runs a Claude Code hook handler safely: always emits valid JSON on stdout and logs errors to stderr.
 */
export async function runHookCli(
  handler: (input: ClaudeHookInput | null) => Promise<Record<string, unknown>>,
  fallbackOutput: Record<string, unknown> = {},
): Promise<void> {
  try {
    const raw = await readStdin()
    const input = parseHookInput(raw)
    const output = await handler(input)
    process.stdout.write(`${JSON.stringify(output)}\n`)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    process.stderr.write(`[eco-infra-emissions] hook error: ${message}\n`)
    process.stdout.write(`${JSON.stringify(fallbackOutput)}\n`)
  }
}
