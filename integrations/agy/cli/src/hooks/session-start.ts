#!/usr/bin/env node
import { pathToFileURL } from "node:url"
import { loadConfig } from "../config/schema.js"
import { AgySessionStore } from "../tracking/session-store.js"
import { runHookCli, type AgyHookInput } from "./common.js"
import { logHookDiagnostic } from "./logger.js"

/**
 * Handles Antigravity `SessionStart` hook: initializes the session record.
 * Returns `{}` per the Antigravity `SessionStart` protojson contract.
 */
export async function handleSessionStart(
  input: AgyHookInput | null,
  options: { dataDir?: string } = {},
): Promise<Record<string, unknown>> {
  if (input?.conversationId) {
    const config = await loadConfig()
    if (config.tracking.enabled && config.tracking.persistSessions) {
      const store = new AgySessionStore({
        dataDir: options.dataDir,
        defaultRegion: config.region,
      })
      await store.initSession({
        conversationId: input.conversationId,
        region: config.region,
        modelName: input.modelName,
        transcriptPath: input.transcriptPath,
        cwd: input.cwd,
      })
      await logHookDiagnostic(
        {
          event: "SessionStart",
          conversationId: input.conversationId,
          transcriptAvailable: Boolean(input.transcriptPath),
          statePersisted: true,
        },
        options.dataDir,
      )
    }
  } else {
    await logHookDiagnostic(
      {
        event: "SessionStart",
        transcriptAvailable: Boolean(input?.transcriptPath),
        statePersisted: false,
        error: "missing conversationId",
      },
      options.dataDir,
    )
  }

  return {}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await runHookCli((input) => handleSessionStart(input), {})
}
