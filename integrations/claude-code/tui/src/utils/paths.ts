import { existsSync, readFileSync } from "node:fs"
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
export function getInstalledPluginsDir(dataDir = getClaudeDataDir()): string {
  const override = process.env.ECO_INFRA_CLAUDE_PLUGINS_DIR?.trim()
  if (override) {
    return override
  }
  return join(dataDir, "plugins")
}

function readInstallPathFromRegistry(pluginsDir: string): string | null {
  const registryPath = join(pluginsDir, "installed_plugins.json")
  if (!existsSync(registryPath)) {
    return null
  }

  try {
    const raw = readFileSync(registryPath, "utf8")
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return null
    }
    const plugins = (parsed as Record<string, unknown>).plugins
    if (typeof plugins !== "object" || plugins === null || Array.isArray(plugins)) {
      return null
    }

    for (const [key, entries] of Object.entries(plugins as Record<string, unknown>)) {
      if (
        key !== "eco-infra-emissions-tracker" &&
        !key.startsWith("eco-infra-emissions-tracker@")
      ) {
        continue
      }
      if (!Array.isArray(entries)) {
        continue
      }
      for (const entry of entries) {
        if (
          typeof entry === "object" &&
          entry !== null &&
          typeof (entry as Record<string, unknown>).installPath === "string"
        ) {
          const installPath = (entry as Record<string, unknown>).installPath as string
          if (existsSync(installPath)) {
            return installPath
          }
        }
      }
    }
  } catch {
    // Ignore malformed installed_plugins.json and fall back to default directory.
  }

  return null
}

/**
 * Returns the installed `eco-infra-emissions-tracker` plugin directory.
 * Checks `installed_plugins.json` (used by Claude Code marketplace/npm installs)
 * before falling back to `~/.claude/plugins/eco-infra-emissions-tracker`.
 */
export function getInstalledPluginDir(dataDir = getClaudeDataDir()): string {
  const pluginsDir = getInstalledPluginsDir(dataDir)
  const fromRegistry = readInstallPathFromRegistry(pluginsDir)
  if (fromRegistry) {
    return fromRegistry
  }
  return join(pluginsDir, "eco-infra-emissions-tracker")
}
