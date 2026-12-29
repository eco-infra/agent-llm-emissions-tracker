#!/usr/bin/env node
import { pathToFileURL } from "node:url"
import { formatDoctorReport, runDoctor } from "./doctor.js"
import { getSessionReport } from "./output/session-report.js"
import {
  installStatusLine,
  uninstallStatusLine,
  type StatusLineInstallOptions,
  type StatusLineInstallResult,
} from "./statusline/installer.js"

export {
  installStatusLine,
  uninstallStatusLine,
  type StatusLineInstallOptions,
  type StatusLineInstallResult,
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
