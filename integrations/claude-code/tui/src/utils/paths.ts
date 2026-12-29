import { homedir } from "node:os"
import { join } from "node:path"

/**
 * Resolves the Claude Code application data directory.
 * Respects `ECO_INFRA_CLAUDE_DATA_DIR` for isolated testing, otherwise `~/.claude`.
 */
export function getClaudeDataDir(): string {
  const override = process.env.ECO_INFRA_CLAUDE_DATA_DIR?.trim()
  if (override) {
    return override
  }
  return join(homedir(), ".claude")
}

/**
 * Returns the directory where Eco-Infra emissions tracking data is persisted.
 */
export function getEmissionsDataDir(dataDir = getClaudeDataDir()): string {
  return join(dataDir, "eco-infra-emissions")
}

/**
 * Returns the directory containing per-session JSON files.
 */
export function getSessionsDir(dataDir = getClaudeDataDir()): string {
  return join(getEmissionsDataDir(dataDir), "sessions")
}

/**
 * Sanitizes a session ID into a safe filename stem.
 */
export function sanitizeSessionId(sessionId: string): string {
  const cleaned = sessionId.replace(/[^a-zA-Z0-9._-]/g, "_")
  return cleaned.length > 0 ? cleaned : "unknown-session"
}

/**
 * Returns the path to a specific session's tracking file.
 */
export function getSessionFilePath(sessionId: string, dataDir = getClaudeDataDir()): string {
  return join(getSessionsDir(dataDir), `${sanitizeSessionId(sessionId)}.json`)
}

/**
 * Returns the Eco-Infra plugin configuration file path.
 */
export function getConfigFilePath(dataDir = getClaudeDataDir()): string {
  const override = process.env.ECO_INFRA_CLAUDE_CONFIG?.trim()
  if (override) {
    return override
  }
  return join(dataDir, "eco-infra-emissions.json")
}

/**
 * Returns the Claude Code `settings.json` path.
 */
export function getClaudeSettingsPath(dataDir = getClaudeDataDir()): string {
  return join(dataDir, "settings.json")
}

/**
 * Returns the path used to back up a user's previous `statusLine` configuration.
 */
export function getStatusLineBackupPath(dataDir = getClaudeDataDir()): string {
  return join(getEmissionsDataDir(dataDir), "statusline-backup.json")
}

/**
 * Returns the path to the dedicated hook diagnostic log file.
 */
export function getHookLogPath(dataDir = getClaudeDataDir()): string {
  return join(getEmissionsDataDir(dataDir), "hooks.log")
}

/**
 * Returns the Claude Code installed plugins cache/directory (`~/.claude/plugins`).
 * Respects `ECO_INFRA_CLAUDE_PLUGINS_DIR` for isolated testing.
 */
export function getInstalledPluginsDir(): string {
  const override = process.env.ECO_INFRA_CLAUDE_PLUGINS_DIR?.trim()
  if (override) {
    return override
  }
  return join(getClaudeDataDir(), "plugins")
}

/**
 * Returns the installed `eco-infra-emissions-tracker` plugin directory.
 */
export function getInstalledPluginDir(): string {
  return join(getInstalledPluginsDir(), "eco-infra-emissions-tracker")
}
