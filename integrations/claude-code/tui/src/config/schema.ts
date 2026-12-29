import { readFile } from "node:fs/promises"
import { getConfigFilePath } from "../utils/paths.js"
import { DEFAULT_CONFIG, type ClaudeEmissionsConfig, type DisplayMode } from "./defaults.js"

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function asBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback
}

function asDisplayMode(value: unknown, fallback: DisplayMode): DisplayMode {
  return value === "compact" || value === "detailed" ? value : fallback
}

function asRegion(value: unknown, fallback: string): string {
  if (typeof value !== "string") {
    return fallback
  }
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : fallback
}

/**
 * Validates and normalizes a partial or untrusted configuration object,
 * filling missing or invalid fields with sensible defaults.
 */
export function validateConfig(raw: unknown): ClaudeEmissionsConfig {
  if (!isRecord(raw)) {
    return structuredClone(DEFAULT_CONFIG)
  }

  const displayRaw = isRecord(raw.display) ? raw.display : {}
  const trackingRaw = isRecord(raw.tracking) ? raw.tracking : {}

  return {
    region: asRegion(raw.region, DEFAULT_CONFIG.region),
    display: {
      mode: asDisplayMode(displayRaw.mode, DEFAULT_CONFIG.display.mode),
      showEnergy: asBoolean(displayRaw.showEnergy, DEFAULT_CONFIG.display.showEnergy),
      showEmissions: asBoolean(displayRaw.showEmissions, DEFAULT_CONFIG.display.showEmissions),
      showTokens: asBoolean(displayRaw.showTokens, DEFAULT_CONFIG.display.showTokens),
      showModel: asBoolean(displayRaw.showModel, DEFAULT_CONFIG.display.showModel),
      color: asBoolean(displayRaw.color, DEFAULT_CONFIG.display.color),
    },
    tracking: {
      enabled: asBoolean(trackingRaw.enabled, DEFAULT_CONFIG.tracking.enabled),
      persistSessions: asBoolean(
        trackingRaw.persistSessions,
        DEFAULT_CONFIG.tracking.persistSessions,
      ),
    },
  }
}

/**
 * Loads configuration from disk, returning defaults if the file is missing or invalid.
 */
export async function loadConfig(configPath = getConfigFilePath()): Promise<ClaudeEmissionsConfig> {
  try {
    const content = await readFile(configPath, "utf8")
    const parsed: unknown = JSON.parse(content)
    return validateConfig(parsed)
  } catch {
    return structuredClone(DEFAULT_CONFIG)
  }
}
