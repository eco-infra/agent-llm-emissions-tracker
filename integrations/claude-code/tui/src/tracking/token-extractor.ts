import { readFile } from "node:fs/promises"

/**
 * Normalized token counts conforming to the calculation engine's Token & Boundary Contract:
 * - `inputTokens`: active (non-cached) input tokens
 * - `outputTokens`: output tokens with reasoning/thinking tokens merged (no double-counting)
 * - `cachedTokens`: cached input tokens excluded from `inputTokens`
 */
export interface NormalizedTokenCounts {
  inputTokens: number
  outputTokens: number
  cachedTokens: number
}

/**
 * Raw token fields observed in Claude Code session JSONL `assistant` entries.
 */
export interface ClaudeTranscriptTokenFields {
  input_tokens?: number
  output_tokens?: number
  cache_read_input_tokens?: number
  cache_creation_input_tokens?: number
  cache_read_tokens?: number
  cache_creation_tokens?: number
  reasoning_tokens?: number
  thinking_tokens?: number
}

/**
 * An extracted inference call from a Claude Code JSONL transcript.
 */
export interface ExtractedInferenceCall {
  callId: string
  sessionId: string
  model: string
  timestamp?: string
  tokens: NormalizedTokenCounts
  measurementSource: "transcript"
}

function toNonNegativeInt(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    return 0
  }
  return Math.trunc(value)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

/**
 * Normalizes Claude Code transcript token fields to the Token & Boundary Contract:
 * - Cached input tokens (`cache_read_input_tokens`, `cache_creation_input_tokens`, etc.)
 *   are excluded from `inputTokens`.
 * - Any separate reasoning/thinking token fields are merged into `outputTokens`
 *   without double-counting.
 */
export function normalizeClaudeTranscriptTokens(
  fields: ClaudeTranscriptTokenFields,
): NormalizedTokenCounts {
  const inputTokens = toNonNegativeInt(fields.input_tokens)
  const output = toNonNegativeInt(fields.output_tokens)
  const reasoning = toNonNegativeInt(fields.reasoning_tokens ?? fields.thinking_tokens)
  const cacheRead = toNonNegativeInt(fields.cache_read_input_tokens ?? fields.cache_read_tokens)
  const cacheWrite = toNonNegativeInt(
    fields.cache_creation_input_tokens ?? fields.cache_creation_tokens,
  )

  return {
    inputTokens,
    outputTokens: output + reasoning,
    cachedTokens: cacheRead + cacheWrite,
  }
}

/**
 * Generates a deterministic, stable `callId` for a Claude Code assistant entry
 * so repeated transcript reads or streaming updates are deduplicated.
 */
export function buildStableCallId(
  sessionId: string,
  messageId: unknown,
  requestId: unknown,
  uuid: unknown,
  timestamp: unknown,
  lineIndex: number,
): string {
  if (typeof messageId === "string" && messageId.trim().length > 0) {
    return `${sessionId}:msg:${messageId.trim()}`
  }
  if (typeof requestId === "string" && requestId.trim().length > 0) {
    return `${sessionId}:req:${requestId.trim()}`
  }
  if (typeof uuid === "string" && uuid.trim().length > 0) {
    return `${sessionId}:uuid:${uuid.trim()}`
  }
  const ts = typeof timestamp === "string" && timestamp.length > 0 ? timestamp : "no-ts"
  return `${sessionId}:line:${lineIndex}:${ts}`
}

/**
 * Parses a single JSONL line from a Claude Code transcript file.
 * Returns `null` if the line is not an `assistant` entry with token usage.
 */
export function parseTranscriptLine(
  line: string,
  sessionId: string,
  lineIndex: number,
): ExtractedInferenceCall | null {
  const trimmed = line.trim()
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

  if (parsed.type !== "assistant") {
    return null
  }

  const message = isRecord(parsed.message) ? parsed.message : undefined
  const usage = isRecord(message?.usage)
    ? message.usage
    : isRecord(parsed.usage)
      ? parsed.usage
      : undefined

  if (!usage) {
    return null
  }

  const hasTokenField =
    typeof usage.input_tokens === "number" ||
    typeof usage.output_tokens === "number" ||
    typeof usage.cache_read_input_tokens === "number" ||
    typeof usage.cache_creation_input_tokens === "number"
  if (!hasTokenField) {
    return null
  }

  const rawModel =
    typeof message?.model === "string"
      ? message.model
      : typeof parsed.model === "string"
        ? parsed.model
        : undefined
  const model = rawModel && rawModel.trim().length > 0 ? rawModel.trim() : "unknown"

  // Skip synthetic internal placeholder entries if they carry zero tokens.
  const tokens = normalizeClaudeTranscriptTokens({
    input_tokens: typeof usage.input_tokens === "number" ? usage.input_tokens : undefined,
    output_tokens: typeof usage.output_tokens === "number" ? usage.output_tokens : undefined,
    cache_read_input_tokens:
      typeof usage.cache_read_input_tokens === "number"
        ? usage.cache_read_input_tokens
        : undefined,
    cache_creation_input_tokens:
      typeof usage.cache_creation_input_tokens === "number"
        ? usage.cache_creation_input_tokens
        : undefined,
    cache_read_tokens:
      typeof usage.cache_read_tokens === "number" ? usage.cache_read_tokens : undefined,
    cache_creation_tokens:
      typeof usage.cache_creation_tokens === "number" ? usage.cache_creation_tokens : undefined,
    reasoning_tokens:
      typeof usage.reasoning_tokens === "number" ? usage.reasoning_tokens : undefined,
    thinking_tokens:
      typeof usage.thinking_tokens === "number" ? usage.thinking_tokens : undefined,
  })

  if (
    model === "<synthetic>" &&
    tokens.inputTokens === 0 &&
    tokens.outputTokens === 0 &&
    tokens.cachedTokens === 0
  ) {
    return null
  }

  const timestamp = typeof parsed.timestamp === "string" ? parsed.timestamp : undefined
  const callId = buildStableCallId(
    sessionId,
    message?.id,
    parsed.requestId,
    parsed.uuid,
    timestamp,
    lineIndex,
  )

  return {
    callId,
    sessionId,
    model,
    timestamp,
    tokens,
    measurementSource: "transcript",
  }
}

/**
 * Extracts all assistant inference calls from a Claude Code JSONL transcript string.
 * When multiple streaming entries share the same `callId`, the latest entry wins so
 * final token counts are preserved without double-counting.
 */
export function extractCallsFromTranscriptContent(
  content: string,
  sessionId: string,
): ExtractedInferenceCall[] {
  const byCallId = new Map<string, ExtractedInferenceCall>()
  const lines = content.split(/\r?\n/)

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
    if (line === undefined) {
      continue
    }
    const call = parseTranscriptLine(line, sessionId, i)
    if (call) {
      byCallId.set(call.callId, call)
    }
  }

  return Array.from(byCallId.values())
}

/**
 * Reads a Claude Code JSONL transcript file and extracts inference calls.
 * Returns an empty array if the transcript file does not exist or cannot be read.
 */
export async function extractCallsFromTranscriptFile(
  transcriptPath: string,
  sessionId: string,
): Promise<ExtractedInferenceCall[]> {
  try {
    const content = await readFile(transcriptPath, "utf8")
    return extractCallsFromTranscriptContent(content, sessionId)
  } catch {
    return []
  }
}
