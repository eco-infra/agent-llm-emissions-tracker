#!/usr/bin/env node
import { pathToFileURL } from "node:url"
import { runHookCli, syncTranscriptFromHook, type ClaudeHookInput } from "./common.js"

export async function handleSessionEnd(
  input: ClaudeHookInput | null,
  options: { dataDir?: string } = {},
): Promise<Record<string, unknown>> {
  if (input) {
    await syncTranscriptFromHook(input, {
      eventName: "SessionEnd",
      markCompleted: true,
      dataDir: options.dataDir,
    })
  }
  return {}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await runHookCli((input) => handleSessionEnd(input), {})
}
