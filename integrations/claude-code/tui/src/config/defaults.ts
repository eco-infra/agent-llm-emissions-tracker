export type DisplayMode = "compact" | "detailed"

export interface DisplayConfig {
  mode: DisplayMode
  showEnergy: boolean
  showEmissions: boolean
  showTokens: boolean
  showModel: boolean
  color: boolean
}

export interface TrackingConfig {
  enabled: boolean
  persistSessions: boolean
}

export interface ClaudeEmissionsConfig {
  region: string
  display: DisplayConfig
  tracking: TrackingConfig
}

export const DEFAULT_CONFIG: ClaudeEmissionsConfig = {
  region: "world-average",
  display: {
    mode: "compact",
    showEnergy: true,
    showEmissions: true,
    showTokens: false,
    showModel: false,
    color: false,
  },
  tracking: {
    enabled: true,
    persistSessions: true,
  },
}
