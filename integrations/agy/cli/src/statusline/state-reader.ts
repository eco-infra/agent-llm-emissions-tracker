import { AgySessionStore, type AgySessionRecord } from "../tracking/session-store.js"

/**
 * Subset of the documented Antigravity CLI `statusLine` stdin JSON payload.
 * Uses `snake_case` fields as documented at https://antigravity.google/docs/cli/statusline/.
 */
export interface AgyStatusLineInput {
  conversation_id?: string
  session_id?: string
  transcript_path?: string
  model?: {
    id?: string
    display_name?: string
    effort?: string
  }
  agent_state?: string
  cwd?: string
  version?: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

/**
 * Parses the JSON payload passed to the status-line script on stdin.
 */
export function parseStatusLineInput(raw: string): AgyStatusLineInput | null {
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

  const modelRaw = isRecord(parsed.model) ? parsed.model : undefined

  return {
    conversation_id:
      typeof parsed.conversation_id === "string" ? parsed.conversation_id : undefined,
    session_id: typeof parsed.session_id === "string" ? parsed.session_id : undefined,
    transcript_path:
      typeof parsed.transcript_path === "string" ? parsed.transcript_path : undefined,
    model: modelRaw
      ? {
          id: typeof modelRaw.id === "string" ? modelRaw.id : undefined,
          display_name:
            typeof modelRaw.display_name === "string" ? modelRaw.display_name : undefined,
          effort: typeof modelRaw.effort === "string" ? modelRaw.effort : undefined,
        }
      : undefined,
    agent_state: typeof parsed.agent_state === "string" ? parsed.agent_state : undefined,
    cwd: typeof parsed.cwd === "string" ? parsed.cwd : undefined,
    version: typeof parsed.version === "string" ? parsed.version : undefined,
  }
}

/**
 * Reads the persisted session tracking record for the active conversation.
 * Performs only local file I/O—no emissions calculations and no network calls.
 */
export async function readStatusLineSession(
  input: AgyStatusLineInput | null,
  dataDir?: string,
): Promise<AgySessionRecord | null> {
  const conversationId = input?.conversation_id ?? input?.session_id
  if (!conversationId) {
    return null
  }

  const store = new AgySessionStore({ dataDir })
  return store.readSession(conversationId)
}
