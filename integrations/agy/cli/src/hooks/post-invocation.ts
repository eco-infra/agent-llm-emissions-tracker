#!/usr/bin/env node
import { pathToFileURL } from "node:url"
import { runHookCli, syncTranscriptFromHook, type AgyHookInput } from "./common.js"

const EMPTY_INVOCATION_RESULT = {
  injectSteps: [],
  terminationBehavior: "",
}

/**
 * Handles Antigravity `PostInvocation` hook: extracts completed model calls from `transcriptPath`,
 * runs emissions estimation via the shared engine, and persists the updated session summary.
 */
export async function handlePostInvocation(
  input: AgyHookInput | null,
  options: { dataDir?: string } = {},
): Promise<Record<string, unknown>> {
  if (input) {
    await syncTranscriptFromHook(input, { eventName: "PostInvocation", dataDir: options.dataDir })
  }
  return { ...EMPTY_INVOCATION_RESULT }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await runHookCli((input) => handlePostInvocation(input), EMPTY_INVOCATION_RESULT)
}
