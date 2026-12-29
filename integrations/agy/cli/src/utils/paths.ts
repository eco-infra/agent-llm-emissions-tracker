import { homedir } from "node:os"
import { join } from "node:path"

/**
 * Resolves the Antigravity CLI application data directory.
 * Respects `ECO_INFRA_AGY_DATA_DIR` for isolated testing, otherwise `~/.gemini/antigravity-cli`.
 */
export function getAgyDataDir(): string {
  const override = process.env.ECO_INFRA_AGY_DATA_DIR?.trim()
  if (override) {
    return override
  }
  return join(homedir(), ".gemini", "antigravity-cli")
}

/**
 * Returns the directory where Eco-Infra emissions tracking data is persisted.
 */
export function getEmissionsDataDir(dataDir = getAgyDataDir()): string {
  return join(dataDir, "eco-infra-emissions")
}

/**
 * Returns the directory containing per-conversation session JSON files.
 */
export function getSessionsDir(dataDir = getAgyDataDir()): string {
  return join(getEmissionsDataDir(dataDir), "sessions")
}

/**
 * Sanitizes a conversation/session ID into a safe filename stem.
 */
export function sanitizeSessionId(sessionId: string): string {
  const cleaned = sessionId.replace(/[^a-zA-Z0-9._-]/g, "_")
  return cleaned.length > 0 ? cleaned : "unknown-session"
}

/**
 * Returns the path to a specific conversation's session tracking file.
 */
export function getSessionFilePath(sessionId: string, dataDir = getAgyDataDir()): string {
  return join(getSessionsDir(dataDir), `${sanitizeSessionId(sessionId)}.json`)
}

/**
 * Returns the Eco-Infra plugin configuration file path.
 */
export function getConfigFilePath(dataDir = getAgyDataDir()): string {
  const override = process.env.ECO_INFRA_AGY_CONFIG?.trim()
  if (override) {
    return override
  }
  return join(dataDir, "eco-infra-emissions.json")
}

/**
 * Returns the Antigravity CLI `settings.json` path.
 */
export function getAgySettingsPath(dataDir = getAgyDataDir()): string {
  return join(dataDir, "settings.json")
}

/**
 * Returns the path used to back up a user's previous `statusLine` configuration.
 */
export function getStatusLineBackupPath(dataDir = getAgyDataDir()): string {
  return join(getEmissionsDataDir(dataDir), "statusline-backup.json")
}

/**
 * Returns the path to the dedicated hook diagnostic log file.
 */
export function getHookLogPath(dataDir = getAgyDataDir()): string {
  return join(getEmissionsDataDir(dataDir), "hooks.log")
}

/**
 * Returns the Antigravity CLI installed plugins directory (`~/.gemini/config/plugins`).
 * Respects `ECO_INFRA_AGY_PLUGINS_DIR` for isolated testing.
 */
export function getInstalledPluginsDir(): string {
  const override = process.env.ECO_INFRA_AGY_PLUGINS_DIR?.trim()
  if (override) {
    return override
  }
  return join(homedir(), ".gemini", "config", "plugins")
}

/**
 * Returns the installed `eco-infra-emissions-tracker` plugin directory.
 */
export function getInstalledPluginDir(): string {
  return join(getInstalledPluginsDir(), "eco-infra-emissions-tracker")
}
