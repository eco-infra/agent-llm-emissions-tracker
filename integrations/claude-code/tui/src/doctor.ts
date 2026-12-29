import { constants } from "node:fs"
import { access, mkdir, readFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { estimateEmissions } from "@eco-infra/light-llm-emissions-calculation-engine"
import {
  getClaudeDataDir,
  getClaudeSettingsPath,
  getInstalledPluginDir,
  getSessionsDir,
} from "./utils/paths.js"

export interface DoctorCheckResult {
  name: string
  ok: boolean
  message: string
  action?: string
}

export interface DoctorReport {
  ok: boolean
  pluginDir: string
  dataDir: string
  checks: DoctorCheckResult[]
}

export interface DoctorOptions {
  pluginDir?: string
  dataDir?: string
}

async function isExecutable(filePath: string): Promise<boolean> {
  try {
    await access(filePath, constants.R_OK | constants.X_OK)
    return true
  } catch {
    return false
  }
}

async function readJsonSafe(filePath: string): Promise<Record<string, unknown> | null> {
  try {
    const raw = await readFile(filePath, "utf8")
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>
    }
    return null
  } catch {
    return null
  }
}

/**
 * Runs end-to-end installation and runtime diagnostics for `@eco-infra/claude-code-tui-emissions-tracker`.
 */
export async function runDoctor(options: DoctorOptions = {}): Promise<DoctorReport> {
  const dataDir = options.dataDir ?? getClaudeDataDir()
  const pluginDir = options.pluginDir ?? getInstalledPluginDir(dataDir)
  const checks: DoctorCheckResult[] = []

  // 1. Plugin installation
  const pluginExists = await access(pluginDir, constants.R_OK)
    .then(() => true)
    .catch(() => false)
  checks.push({
    name: "Plugin installation",
    ok: pluginExists,
    message: pluginExists
      ? `Installed at ${pluginDir}`
      : `Plugin directory not found at ${pluginDir}`,
    action: pluginExists
      ? undefined
      : "Run: pnpm --filter @eco-infra/claude-code-tui-emissions-tracker package && claude --plugin-dir ./integrations/claude-code/tui/dist-plugin",
  })

  // 2. Manifest validity
  const manifest = await readJsonSafe(join(pluginDir, ".claude-plugin", "plugin.json"))
  const manifestValid = Boolean(
    manifest && typeof manifest.name === "string" && typeof manifest.version === "string",
  )
  checks.push({
    name: "Manifest validity",
    ok: manifestValid,
    message: manifestValid
      ? `Valid .claude-plugin/plugin.json (${String(manifest?.name)}@${String(manifest?.version)})`
      : `Missing or invalid .claude-plugin/plugin.json in ${pluginDir}`,
    action: manifestValid ? undefined : "Reinstall or repackage the Claude Code plugin.",
  })

  // 3. Hook registration
  const hooksJson = await readJsonSafe(join(pluginDir, "hooks", "hooks.json"))
  const hookGroup =
    hooksJson && typeof hooksJson.hooks === "object" && hooksJson.hooks !== null
      ? (hooksJson.hooks as Record<string, unknown>)
      : null
  const requiredEvents = ["SessionStart", "PostToolUse", "Stop", "SessionEnd"]
  const missingEvents = requiredEvents.filter(
    (evt) => !hookGroup || !Array.isArray(hookGroup[evt]) || hookGroup[evt].length === 0,
  )
  checks.push({
    name: "Hook registration",
    ok: missingEvents.length === 0,
    message:
      missingEvents.length === 0
        ? `All 4 lifecycle hooks registered (${requiredEvents.join(", ")})`
        : `Missing hook registrations: ${missingEvents.join(", ")}`,
    action:
      missingEvents.length === 0 ? undefined : "Ensure hooks/hooks.json registers all 4 events.",
  })

  // 4. Hook executable availability
  const hookFiles = [
    "dist/hooks/session-start.js",
    "dist/hooks/post-tool-use.js",
    "dist/hooks/stop.js",
    "dist/hooks/session-end.js",
  ]
  const missingHookFiles: string[] = []
  for (const rel of hookFiles) {
    if (!(await isExecutable(resolve(pluginDir, rel)))) {
      missingHookFiles.push(rel)
    }
  }
  checks.push({
    name: "Hook executables",
    ok: missingHookFiles.length === 0,
    message:
      missingHookFiles.length === 0
        ? "All hook scripts exist and are executable"
        : `Missing or non-executable hook scripts: ${missingHookFiles.join(", ")}`,
    action:
      missingHookFiles.length === 0
        ? undefined
        : "Rebuild and repackage the plugin so dist/hooks/*.js are present and executable.",
  })

  // 5. Status-line executable availability
  const statuslinePath = resolve(pluginDir, "dist", "statusline", "index.js")
  const statuslineExecOk = await isExecutable(statuslinePath)
  checks.push({
    name: "Status-line executable",
    ok: statuslineExecOk,
    message: statuslineExecOk
      ? `Executable found at ${statuslinePath}`
      : `Status-line script missing or not executable at ${statuslinePath}`,
    action: statuslineExecOk
      ? undefined
      : "Rebuild and repackage the plugin so dist/statusline/index.js is executable.",
  })

  // 6. Status-line configuration in settings.json
  const settingsPath = getClaudeSettingsPath(dataDir)
  const settings = await readJsonSafe(settingsPath)
  const statusLine =
    settings && typeof settings.statusLine === "object" && settings.statusLine !== null
      ? (settings.statusLine as Record<string, unknown>)
      : null
  const statusLineConfigured = Boolean(
    statusLine &&
      statusLine.type === "command" &&
      typeof statusLine.command === "string" &&
      (statusLine.command.includes("eco-claude-statusline") ||
        statusLine.command.includes("statusline/index.js")),
  )
  checks.push({
    name: "Status-line configuration",
    ok: statusLineConfigured,
    message: statusLineConfigured
      ? `Configured in ${settingsPath}`
      : `statusLine not configured in ${settingsPath}`,
    action: statusLineConfigured ? undefined : "Run: claude-eco-infra statusline-install",
  })

  // 7. Session storage
  const sessionsDir = getSessionsDir(dataDir)
  let storageOk = false
  try {
    await mkdir(sessionsDir, { recursive: true })
    await access(sessionsDir, constants.R_OK | constants.W_OK)
    storageOk = true
  } catch {
    storageOk = false
  }
  checks.push({
    name: "Session storage",
    ok: storageOk,
    message: storageOk
      ? `Writable at ${sessionsDir}`
      : `Cannot access or create session storage at ${sessionsDir}`,
    action: storageOk ? undefined : `Check directory permissions for ${sessionsDir}.`,
  })

  // 8. Shared calculation engine
  let engineOk = false
  let engineMsg = ""
  try {
    const sample = estimateEmissions({
      model: "claude-sonnet-4-5-20250929",
      inputTokens: 100,
      outputTokens: 50,
      familyHint: "mid",
    })
    engineOk = sample.energy.estimatedWh > 0 && sample.emissions.estimatedGramsCO2e > 0
    engineMsg = engineOk
      ? `Calculation engine operational (registry ${sample.provenance.registryVersion})`
      : "Calculation engine returned zero estimates"
  } catch (error) {
    engineOk = false
    engineMsg = `Calculation engine error: ${error instanceof Error ? error.message : String(error)}`
  }
  checks.push({
    name: "Calculation engine",
    ok: engineOk,
    message: engineMsg,
    action: engineOk
      ? undefined
      : "Ensure dist/data/*.json registries are packaged with the plugin.",
  })

  return {
    ok: checks.every((c) => c.ok),
    pluginDir,
    dataDir,
    checks,
  }
}

/**
 * Formats a `DoctorReport` for human-readable terminal output.
 */
export function formatDoctorReport(report: DoctorReport): string {
  const lines = [
    "Eco-Infra Claude Code TUI Doctor",
    `Plugin dir: ${report.pluginDir}`,
    `Data dir:   ${report.dataDir}`,
    "",
  ]

  for (const check of report.checks) {
    const icon = check.ok ? "✔" : "✖"
    lines.push(`${icon} ${check.name}: ${check.message}`)
    if (!check.ok && check.action) {
      lines.push(`  → ${check.action}`)
    }
  }

  lines.push("", report.ok ? "All checks passed." : "One or more checks failed.")
  return lines.join("\n")
}
