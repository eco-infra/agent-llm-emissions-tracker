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
 * Raw token fields observed in Antigravity CLI `transcript.jsonl` `MODEL` / `PLANNER_RESPONSE` entries.
 */
export interface AgyTranscriptTokenFields {
  input_tokens?: number
  output_tokens?: number
  cache_read_tokens?: number
  cache_write_tokens?: number
  cache_creation_tokens?: number
  cache_creation_input_tokens?: number
  reasoning_tokens?: number
  thinking_tokens?: number
}

/**
 * An extracted inference call from an Antigravity CLI transcript.
 */
export interface ExtractedInferenceCall {
  callId: string
  conversationId: string
  stepIndex?: number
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
 * Normalizes Antigravity transcript token fields to the Token & Boundary Contract:
 * - Cached input tokens (`cache_read_tokens`, `cache_write_tokens` / `cache_creation_*`)
 *   are excluded from `inputTokens`.
 * - Reasoning/thinking tokens (`reasoning_tokens`, `thinking_tokens`) are merged into
 *   `outputTokens` without double-counting.
 */
export function normalizeAgyTranscriptTokens(
  fields: AgyTranscriptTokenFields,
): NormalizedTokenCounts {
  const inputTokens = toNonNegativeInt(fields.input_tokens)
  const output = toNonNegativeInt(fields.output_tokens)
  const reasoning = toNonNegativeInt(fields.reasoning_tokens ?? fields.thinking_tokens)
  const cacheRead = toNonNegativeInt(fields.cache_read_tokens)
  const cacheWrite = toNonNegativeInt(
    fields.cache_write_tokens ??
      fields.cache_creation_tokens ??
      fields.cache_creation_input_tokens,
  )

  return {
    inputTokens,
    outputTokens: output + reasoning,
    cachedTokens: cacheRead + cacheWrite,
  }
}

/**
 * Generates a deterministic, stable `callId` for an Antigravity transcript step
 * so repeated transcript reads are deduplicated by the calculation engine.
 */
export function buildStableCallId(
  conversationId: string,
  stepIndex: unknown,
  createdAt: unknown,
  lineIndex: number,
): string {
  if (typeof stepIndex === "number" && Number.isInteger(stepIndex) && stepIndex >= 0) {
    return `${conversationId}:step:${stepIndex}`
  }
  const ts = typeof createdAt === "string" && createdAt.length > 0 ? createdAt : "no-ts"
  return `${conversationId}:line:${lineIndex}:${ts}`
}

/**
 * Parses a single JSONL line from an Antigravity CLI `transcript.jsonl` file.
 * Returns `null` if the line is not a completed model inference step with token counts.
 */
export function parseTranscriptLine(
  line: string,
  conversationId: string,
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

  const isModelStep = parsed.source === "MODEL" || parsed.type === "PLANNER_RESPONSE"
  if (!isModelStep) {
    return null
  }

  if (typeof parsed.status === "string" && parsed.status !== "DONE") {
    return null
  }

  const hasTokenField =
    typeof parsed.input_tokens === "number" || typeof parsed.output_tokens === "number"
  if (!hasTokenField) {
    return null
  }

  const model =
    typeof parsed.model === "string" && parsed.model.trim().length > 0
      ? parsed.model.trim()
      : "unknown"

  const tokens = normalizeAgyTranscriptTokens({
    input_tokens: typeof parsed.input_tokens === "number" ? parsed.input_tokens : undefined,
    output_tokens: typeof parsed.output_tokens === "number" ? parsed.output_tokens : undefined,
    cache_read_tokens:
      typeof parsed.cache_read_tokens === "number" ? parsed.cache_read_tokens : undefined,
    cache_write_tokens:
      typeof parsed.cache_write_tokens === "number" ? parsed.cache_write_tokens : undefined,
    cache_creation_tokens:
      typeof parsed.cache_creation_tokens === "number" ? parsed.cache_creation_tokens : undefined,
    cache_creation_input_tokens:
      typeof parsed.cache_creation_input_tokens === "number"
        ? parsed.cache_creation_input_tokens
        : undefined,
    reasoning_tokens:
      typeof parsed.reasoning_tokens === "number" ? parsed.reasoning_tokens : undefined,
    thinking_tokens:
      typeof parsed.thinking_tokens === "number" ? parsed.thinking_tokens : undefined,
  })

  const stepIndex =
    typeof parsed.step_index === "number" && Number.isInteger(parsed.step_index)
      ? parsed.step_index
      : undefined

  const timestamp = typeof parsed.created_at === "string" ? parsed.created_at : undefined

  return {
    callId: buildStableCallId(conversationId, stepIndex, timestamp, lineIndex),
    conversationId,
    stepIndex,
    model,
    timestamp,
    tokens,
    measurementSource: "transcript",
  }
}

/**
 * Extracts all completed model inference calls from an Antigravity CLI `transcript.jsonl` string.
 */
export function extractCallsFromTranscriptContent(
  content: string,
  conversationId: string,
): ExtractedInferenceCall[] {
  const calls: ExtractedInferenceCall[] = []
  const lines = content.split(/\r?\n/)

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
    if (line === undefined) {
      continue
    }
    const call = parseTranscriptLine(line, conversationId, i)
    if (call) {
      calls.push(call)
    }
  }

  return calls
}

/**
 * Reads an Antigravity CLI `transcript.jsonl` file and extracts inference calls.
 * Returns an empty array if the transcript file does not exist or cannot be read.
 */
export async function extractCallsFromTranscriptFile(
  transcriptPath: string,
  conversationId: string,
): Promise<ExtractedInferenceCall[]> {
  try {
    const content = await readFile(transcriptPath, "utf8")
    return extractCallsFromTranscriptContent(content, conversationId)
  } catch {
    return []
  }
}
