#!/usr/bin/env node
import { pathToFileURL } from "node:url"
import { runHookCli, syncTranscriptFromHook, type AgyHookInput } from "./common.js"

const EMPTY_INVOCATION_RESULT = {
  injectSteps: [],
  terminationBehavior: "",
}

/**
 * Handles Antigravity `PreInvocation` hook: syncs any prior completed steps from the transcript.
 * Returns strict `PreInvocationHookResult` without injecting steps or altering execution.
 */
export async function handlePreInvocation(
  input: AgyHookInput | null,
  options: { dataDir?: string } = {},
): Promise<Record<string, unknown>> {
  if (input) {
    await syncTranscriptFromHook(input, { eventName: "PreInvocation", dataDir: options.dataDir })
  }
  return { ...EMPTY_INVOCATION_RESULT }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await runHookCli((input) => handlePreInvocation(input), EMPTY_INVOCATION_RESULT)
}
