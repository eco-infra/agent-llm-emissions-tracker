#!/usr/bin/env node
import { existsSync } from "node:fs"
import { readFile, unlink } from "node:fs/promises"
import { dirname, resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { formatDoctorReport, runDoctor } from "./doctor.js"
import { getSessionReport } from "./output/session-report.js"
import { atomicWriteJson } from "./utils/atomic-write.js"
import {
  getAgySettingsPath,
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
 * Safely installs the Eco-Infra status-line command in `~/.gemini/antigravity-cli/settings.json`.
 * Preserves unrelated user settings and refuses to overwrite an existing `statusLine` unless `force` is true.
 */
export async function installStatusLine(
  options: StatusLineInstallOptions = {},
): Promise<StatusLineInstallResult> {
  const settingsPath = getAgySettingsPath(options.dataDir)
  const backupPath = getStatusLineBackupPath(options.dataDir)
  const settings = await readJsonObject(settingsPath)
  const command = options.command ?? getDefaultStatusLineCommand(options.pluginDir)

  const existing = settings.statusLine
  const existingCmd =
    typeof existing === "object" &&
    existing !== null &&
    typeof (existing as Record<string, unknown>).command === "string"
      ? ((existing as Record<string, unknown>).command as string)
      : ""
  const isAlreadyEcoInfra =
    existingCmd.includes("eco-agy-statusline") || existingCmd.includes("statusline/index.js")

  if (existing !== undefined && !isAlreadyEcoInfra && !options.force) {
    return {
      changed: false,
      settingsPath,
      message:
        `Existing statusLine configuration found in ${settingsPath}. ` +
        `Re-run with --force to back it up and replace it, or configure manually.`,
    }
  }

  if (existing !== undefined && !isAlreadyEcoInfra) {
    await atomicWriteJson(backupPath, { statusLine: existing })
  }

  settings.statusLine = {
    type: "command",
    command,
    stack_with_default: true,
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
  const settingsPath = getAgySettingsPath(options.dataDir)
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

  if (settings.statusLine !== undefined) {
    delete settings.statusLine
    await atomicWriteJson(settingsPath, settings)
    return {
      changed: true,
      settingsPath,
      message: `Removed statusLine configuration from ${settingsPath}.`,
    }
  }

  return {
    changed: false,
    settingsPath,
    message: `No statusLine configuration found in ${settingsPath}.`,
  }
}

async function main(): Promise<void> {
  const args = process.argv.slice(2)
  const subcommand = args[0] ?? "report"

  if (subcommand === "report") {
    const compact = args.includes("--compact")
    const json = args.includes("--json")
    const conversationId = args.find((a) => a !== "report" && !a.startsWith("--"))
    const { record, text } = await getSessionReport({ conversationId, compact, json })
    process.stdout.write(`${text}\n`)
    if (!record) {
      process.exitCode = 1
    }
    return
  }

  if (subcommand === "statusline-install") {
    const force = args.includes("--force")
    const result = await installStatusLine({ force })
    process.stdout.write(`${result.message}\n`)
    if (!result.changed) {
      process.exitCode = 1
    }
    return
  }

  if (subcommand === "statusline-uninstall") {
    const result = await uninstallStatusLine()
    process.stdout.write(`${result.message}\n`)
    return
  }

  if (subcommand === "doctor") {
    const json = args.includes("--json")
    const report = await runDoctor()
    process.stdout.write(json ? `${JSON.stringify(report, null, 2)}\n` : `${formatDoctorReport(report)}\n`)
    if (!report.ok) {
      process.exitCode = 1
    }
    return
  }

  process.stdout.write(
    [
      "Usage: agy-eco-infra <command> [options]",
      "",
      "Commands:",
      "  doctor [--json]                                Verify plugin, hooks, statusLine, and storage",
      "  report [conversationId] [--compact] [--json]   Print session emissions report",
      "  statusline-install [--force]                   Configure agy settings.json statusLine",
      "  statusline-uninstall                           Remove/restore agy settings.json statusLine",
      "",
    ].join("\n"),
  )
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main()
}
