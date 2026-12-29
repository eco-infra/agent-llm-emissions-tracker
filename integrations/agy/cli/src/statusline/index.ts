#!/usr/bin/env node
import { pathToFileURL } from "node:url"
import { loadConfig } from "../config/schema.js"
import { readStdin } from "../hooks/common.js"
import { formatStatusLine } from "./formatter.js"
import { parseStatusLineInput, readStatusLineSession } from "./state-reader.js"

/**
 * Generates the status-line text from raw stdin JSON.
 */
export async function renderStatusLineFromStdin(
  rawStdin: string,
  options: { dataDir?: string } = {},
): Promise<string> {
  const config = await loadConfig()
  if (!config.tracking.enabled) {
    return ""
  }

  const input = parseStatusLineInput(rawStdin)
  const record = await readStatusLineSession(input, options.dataDir)
  return formatStatusLine(record, input, config)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const raw = await readStdin()
    const line = await renderStatusLineFromStdin(raw)
    if (line.length > 0) {
      process.stdout.write(`${line}\n`)
    }
  } catch {
    // Status line must exit quickly and never print errors to stdout.
  }
}
