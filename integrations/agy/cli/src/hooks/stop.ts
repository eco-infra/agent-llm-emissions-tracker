#!/usr/bin/env node
import { pathToFileURL } from "node:url"
import { runHookCli, syncTranscriptFromHook, type AgyHookInput } from "./common.js"

const ALLOW_STOP_RESULT = {
  decision: "allow",
}

/**
 * Handles Antigravity `Stop` hook: performs a final transcript sync and marks the
 * session record as completed. Always allows the agent to stop cleanly.
 */
export async function handleStop(
  input: AgyHookInput | null,
  options: { dataDir?: string } = {},
): Promise<Record<string, unknown>> {
  if (input) {
    await syncTranscriptFromHook(input, {
      eventName: "Stop",
      markCompleted: true,
      dataDir: options.dataDir,
    })
  }
  return { ...ALLOW_STOP_RESULT }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await runHookCli((input) => handleStop(input), ALLOW_STOP_RESULT)
}
