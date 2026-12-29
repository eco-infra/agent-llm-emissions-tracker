import { loadConfig } from "../config/schema.js"
import { AgySessionStore } from "../tracking/session-store.js"
import { extractCallsFromTranscriptFile } from "../tracking/token-extractor.js"
import { logHookDiagnostic } from "./logger.js"

export interface AgyHookInput {
  conversationId?: string
  workspacePaths?: string[]
  transcriptPath?: string
  artifactDirectoryPath?: string
  modelName?: string
  lastUserInput?: string
  hookEventName?: string
  cwd?: string
  invocationNum?: number
  initialNumSteps?: number
  executionNum?: number
  terminationReason?: string
  error?: string
  fullyIdle?: boolean
  continuationActive?: boolean
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

/**
 * Safely parses a hook JSON payload from raw stdin text.
 * Returns `null` on empty or malformed input without throwing.
 */
export function parseHookInput(raw: string): AgyHookInput | null {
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
    conversationId: typeof parsed.conversationId === "string" ? parsed.conversationId : undefined,
    workspacePaths: Array.isArray(parsed.workspacePaths)
      ? parsed.workspacePaths.filter((p): p is string => typeof p === "string")
      : undefined,
    transcriptPath: typeof parsed.transcriptPath === "string" ? parsed.transcriptPath : undefined,
    artifactDirectoryPath:
      typeof parsed.artifactDirectoryPath === "string" ? parsed.artifactDirectoryPath : undefined,
    modelName: typeof parsed.modelName === "string" ? parsed.modelName : undefined,
    lastUserInput: typeof parsed.lastUserInput === "string" ? parsed.lastUserInput : undefined,
    hookEventName: typeof parsed.hookEventName === "string" ? parsed.hookEventName : undefined,
    cwd: typeof parsed.cwd === "string" ? parsed.cwd : undefined,
    invocationNum: typeof parsed.invocationNum === "number" ? parsed.invocationNum : undefined,
    initialNumSteps: typeof parsed.initialNumSteps === "number" ? parsed.initialNumSteps : undefined,
    executionNum: typeof parsed.executionNum === "number" ? parsed.executionNum : undefined,
    terminationReason:
      typeof parsed.terminationReason === "string" ? parsed.terminationReason : undefined,
    error: typeof parsed.error === "string" ? parsed.error : undefined,
    fullyIdle: typeof parsed.fullyIdle === "boolean" ? parsed.fullyIdle : undefined,
    continuationActive:
      typeof parsed.continuationActive === "boolean" ? parsed.continuationActive : undefined,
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
  input: AgyHookInput,
  options: { eventName?: string; markCompleted?: boolean; dataDir?: string } = {},
): Promise<void> {
  const event = options.eventName ?? input.hookEventName ?? "unknown"
  const transcriptAvailable = Boolean(input.transcriptPath)

  if (!input.conversationId) {
    await logHookDiagnostic(
      {
        event,
        transcriptAvailable,
        extractedCalls: 0,
        emissionsCalculated: false,
        statePersisted: false,
        error: "missing conversationId",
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
        conversationId: input.conversationId,
        transcriptAvailable,
        extractedCalls: 0,
        emissionsCalculated: false,
        statePersisted: false,
      },
      options.dataDir,
    )
    return
  }

  const store = new AgySessionStore({
    dataDir: options.dataDir,
    defaultRegion: config.region,
  })

  const calls = input.transcriptPath
    ? await extractCallsFromTranscriptFile(input.transcriptPath, input.conversationId)
    : []

  const record = await store.syncCalls(input.conversationId, calls, {
    region: config.region,
    modelName: input.modelName,
    transcriptPath: input.transcriptPath,
    cwd: input.cwd,
    markCompleted: options.markCompleted,
    terminationReason: input.terminationReason,
  })

  await logHookDiagnostic(
    {
      event,
      conversationId: input.conversationId,
      transcriptAvailable,
      extractedCalls: calls.length,
      emissionsCalculated: record.summary.callCount > 0,
      statePersisted: true,
    },
    options.dataDir,
  )
}

/**
 * Runs a hook handler safely: always emits valid JSON on stdout and logs errors to stderr.
 */
export async function runHookCli(
  handler: (input: AgyHookInput | null) => Promise<Record<string, unknown>>,
  fallbackOutput: Record<string, unknown>,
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
