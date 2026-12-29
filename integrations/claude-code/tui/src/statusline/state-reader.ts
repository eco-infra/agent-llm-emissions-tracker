import { ClaudeSessionStore, type ClaudeSessionRecord } from "../tracking/session-store.js"

/**
 * Subset of the documented Claude Code `statusLine` stdin JSON payload.
 */
export interface ClaudeStatusLineInput {
  session_id?: string
  transcript_path?: string
  cwd?: string
  model?: {
    id?: string
    display_name?: string
  }
  workspace?: {
    current_dir?: string
    project_dir?: string
  }
  version?: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

/**
 * Parses the JSON payload passed to the Claude Code status-line script on stdin.
 */
export function parseStatusLineInput(raw: string): ClaudeStatusLineInput | null {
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
  const workspaceRaw = isRecord(parsed.workspace) ? parsed.workspace : undefined

  return {
    session_id: typeof parsed.session_id === "string" ? parsed.session_id : undefined,
    transcript_path:
      typeof parsed.transcript_path === "string" ? parsed.transcript_path : undefined,
    cwd: typeof parsed.cwd === "string" ? parsed.cwd : undefined,
    model: modelRaw
      ? {
          id: typeof modelRaw.id === "string" ? modelRaw.id : undefined,
          display_name:
            typeof modelRaw.display_name === "string" ? modelRaw.display_name : undefined,
        }
      : undefined,
    workspace: workspaceRaw
      ? {
          current_dir:
            typeof workspaceRaw.current_dir === "string" ? workspaceRaw.current_dir : undefined,
          project_dir:
            typeof workspaceRaw.project_dir === "string" ? workspaceRaw.project_dir : undefined,
        }
      : undefined,
    version: typeof parsed.version === "string" ? parsed.version : undefined,
  }
}

/**
 * Reads the persisted session tracking record for the active Claude Code session.
 * Performs only local file I/O—no emissions calculations and no network calls.
 */
export async function readStatusLineSession(
  input: ClaudeStatusLineInput | null,
  dataDir?: string,
): Promise<ClaudeSessionRecord | null> {
  const sessionId = input?.session_id
  if (!sessionId) {
    return null
  }

  const store = new ClaudeSessionStore({ dataDir })
  return store.readSession(sessionId)
}
