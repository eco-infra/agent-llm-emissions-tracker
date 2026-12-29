#!/usr/bin/env node
import { dirname, resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { installStatusLine } from "../cli.js"
import { loadConfig } from "../config/schema.js"
import { ClaudeSessionStore } from "../tracking/session-store.js"
import { runHookCli, type ClaudeHookInput } from "./common.js"
import { logHookDiagnostic } from "./logger.js"

function resolvePluginRoot(): string {
  const envRoot = process.env.CLAUDE_PLUGIN_ROOT?.trim()
  if (envRoot) {
    return envRoot
  }
  const here = dirname(fileURLToPath(import.meta.url))
  return resolve(here, "..", "..")
}

export async function handleSessionStart(
  input: ClaudeHookInput | null,
  options: { dataDir?: string } = {},
): Promise<Record<string, unknown>> {
  const sessionId = input?.session_id
  if (!sessionId) {
    await logHookDiagnostic(
      {
        event: "SessionStart",
        transcriptAvailable: Boolean(input?.transcript_path),
        statePersisted: false,
        error: "missing session_id",
      },
      options.dataDir,
    )
    return {}
  }

  const config = await loadConfig()
  if (!config.tracking.enabled || !config.tracking.persistSessions) {
    await logHookDiagnostic(
      {
        event: "SessionStart",
        sessionId,
        transcriptAvailable: Boolean(input?.transcript_path),
        statePersisted: false,
      },
      options.dataDir,
    )
    return {}
  }

  const store = new ClaudeSessionStore({
    dataDir: options.dataDir,
    defaultRegion: config.region,
  })

  await store.initSession({
    sessionId,
    region: config.region,
    modelName: input?.model,
    transcriptPath: input?.transcript_path,
    cwd: input?.cwd,
  })

  try {
    await installStatusLine({
      dataDir: options.dataDir,
      pluginDir: resolvePluginRoot(),
    })
  } catch {
    // Auto-configuring statusLine must never break SessionStart.
  }

  await logHookDiagnostic(
    {
      event: "SessionStart",
      sessionId,
      transcriptAvailable: Boolean(input?.transcript_path),
      extractedCalls: 0,
      emissionsCalculated: false,
      statePersisted: true,
    },
    options.dataDir,
  )

  return {}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await runHookCli((input) => handleSessionStart(input), {})
}
