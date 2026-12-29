#!/usr/bin/env node
import { existsSync } from "node:fs"
import { readFile, unlink } from "node:fs/promises"
import { dirname, resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { formatDoctorReport, runDoctor } from "./doctor.js"
import { getSessionReport } from "./output/session-report.js"
import { atomicWriteJson } from "./utils/atomic-write.js"
import {
  getClaudeSettingsPath,
  getInstalledPluginDir,
  getStatusLineBackupPath,
} from "./utils/paths.js"

export interface StatusLineInstallOptions {
  dataDir?: string
  pluginDir?: string
  command?: string
  force?: boolean
}

export interface StatusLineInstallResult {
  changed: boolean
  message: string
  settingsPath: string
}

function getDefaultStatusLineCommand(pluginDir = getInstalledPluginDir()): string {
  const installedScript = resolve(pluginDir, "dist", "statusline", "index.js")
  if (existsSync(installedScript)) {
    return `node ${JSON.stringify(installedScript)}`
  }
  const here = dirname(fileURLToPath(import.meta.url))
  return `node ${JSON.stringify(resolve(here, "statusline", "index.js"))}`
}

async function readJsonObject(filePath: string): Promise<Record<string, unknown>> {
  try {
    const content = await readFile(filePath, "utf8")
    const parsed: unknown = JSON.parse(content)
    if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>
    }
  } catch {
    // Missing or unreadable file defaults to empty object.
  }
  return {}
}

/**
 * Safely installs the Eco-Infra status-line command in `~/.claude/settings.json`.
 * Preserves unrelated user settings and refuses to overwrite an existing `statusLine` unless `force` is true.
 */
export async function installStatusLine(
  options: StatusLineInstallOptions = {},
): Promise<StatusLineInstallResult> {
  const settingsPath = getClaudeSettingsPath(options.dataDir)
  const backupPath = getStatusLineBackupPath(options.dataDir)
  const settings = await readJsonObject(settingsPath)
  const command =
    options.command ??
    getDefaultStatusLineCommand(options.pluginDir ?? getInstalledPluginDir(options.dataDir))

  const existing = settings.statusLine
  const existingCmd =
    typeof existing === "object" &&
    existing !== null &&
    typeof (existing as Record<string, unknown>).command === "string"
      ? ((existing as Record<string, unknown>).command as string)
      : ""
  const isAlreadyEcoInfra =
    existingCmd.includes("eco-claude-statusline") || existingCmd.includes("statusline/index.js")

  if (existing !== undefined && !isAlreadyEcoInfra && !options.force) {
    return {
      changed: false,
      settingsPath,
      message:
        `Existing statusLine configuration found in ${settingsPath}. ` +
        `Re-run with --force to back it up and replace it, or configure manually.`,
    }
  }

  if (isAlreadyEcoInfra && existingCmd === command) {
    return {
      changed: false,
      settingsPath,
      message: `Eco-Infra statusLine is already up to date in ${settingsPath}.`,
    }
  }

  if (existing !== undefined && !isAlreadyEcoInfra) {
    await atomicWriteJson(backupPath, { statusLine: existing })
  }

  settings.statusLine = {
    type: "command",
    command,
    padding: 0,
  }

  await atomicWriteJson(settingsPath, settings)
  return {
    changed: true,
    settingsPath,
    message: `Configured Eco-Infra statusLine in ${settingsPath}.`,
  }
}

/**
 * Removes the Eco-Infra status-line configuration from `settings.json` and restores
 * any previously backed up `statusLine` configuration.
 */
export async function uninstallStatusLine(
  options: { dataDir?: string } = {},
): Promise<StatusLineInstallResult> {
  const settingsPath = getClaudeSettingsPath(options.dataDir)
  const backupPath = getStatusLineBackupPath(options.dataDir)
  const settings = await readJsonObject(settingsPath)

  const backup = await readJsonObject(backupPath)
  if (backup.statusLine !== undefined) {
    settings.statusLine = backup.statusLine
    await atomicWriteJson(settingsPath, settings)
    await unlink(backupPath).catch(() => {})
    return {
      changed: true,
      settingsPath,
      message: `Restored previous statusLine configuration in ${settingsPath}.`,
    }
  }

  if (settings.statusLine === undefined) {
    return {
      changed: false,
      settingsPath,
      message: `No statusLine configuration found in ${settingsPath}.`,
    }
  }

  delete settings.statusLine
  await atomicWriteJson(settingsPath, settings)
  return {
    changed: true,
    settingsPath,
    message: `Removed Eco-Infra statusLine configuration from ${settingsPath}.`,
  }
}

function printHelp(): void {
  process.stdout.write(
    [
      "claude-eco-infra — Eco-Infra emissions tracker CLI for Claude Code TUI",
      "",
      "Commands:",
      "  report [sessionId] [--compact] [--json]   Show session emissions report",
      "  statusline-install [--force]              Configure Claude Code statusLine",
      "  statusline-uninstall                      Remove/restore Claude Code statusLine",
      "  doctor                                    Verify plugin, hooks, and statusLine",
      "",
    ].join("\n"),
  )
}

export async function runCli(argv: readonly string[]): Promise<number> {
  const [command, ...rest] = argv
  const flags = new Set(rest.filter((arg) => arg.startsWith("--")))
  const positional = rest.filter((arg) => !arg.startsWith("--"))

  if (!command || command === "--help" || command === "-h" || command === "help") {
    printHelp()
    return 0
  }

  if (command === "report") {
    const { record, text } = await getSessionReport({
      sessionId: positional[0],
      compact: flags.has("--compact"),
      json: flags.has("--json"),
    })
    process.stdout.write(`${text}\n`)
    return record ? 0 : 1
  }

  if (command === "statusline-install") {
    const result = await installStatusLine({ force: flags.has("--force") })
    process.stdout.write(`${result.message}\n`)
    return result.changed ? 0 : 1
  }

  if (command === "statusline-uninstall") {
    const result = await uninstallStatusLine()
    process.stdout.write(`${result.message}\n`)
    return 0
  }

  if (command === "doctor") {
    const report = await runDoctor()
    process.stdout.write(`${formatDoctorReport(report)}\n`)
    return report.ok ? 0 : 1
  }

  process.stderr.write(`Unknown command: ${command}\n`)
  printHelp()
  return 1
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const exitCode = await runCli(process.argv.slice(2))
  process.exit(exitCode)
}
