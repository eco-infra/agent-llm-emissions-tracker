import { mkdir, readdir, readFile } from "node:fs/promises"
import type {
  EmissionsEstimateResult,
  EstimateEmissionsOptions,
  SessionAggregateResult,
} from "@eco-infra/light-llm-emissions-calculation-engine"
import { atomicWriteJson, withFileLock } from "../utils/atomic-write.js"
import { getClaudeDataDir, getSessionFilePath, getSessionsDir } from "../utils/paths.js"
import { aggregateSessionCalls, type ModelBreakdownEntry } from "./aggregation.js"
import { estimateInferenceCall } from "./emissions-tracker.js"
import type { ExtractedInferenceCall } from "./token-extractor.js"

export type SessionStatus = "active" | "completed"

export interface ClaudeSessionRecord {
  version: 1
  sessionId: string
  status: SessionStatus
  startedAt: string
  updatedAt: string
  completedAt?: string
  terminationReason?: string
  region: string
  lastModel?: string
  transcriptPath?: string
  cwd?: string
  cachedTokensTotal: number
  calls: EmissionsEstimateResult[]
  summary: SessionAggregateResult
  byModel: Record<string, ModelBreakdownEntry>
}

export interface SessionStoreOptions {
  dataDir?: string
  defaultRegion?: string
  estimateOptions?: EstimateEmissionsOptions
}

function createEmptyRecord(
  sessionId: string,
  region: string,
  now: string,
): ClaudeSessionRecord {
  const { summary, byModel } = aggregateSessionCalls([])
  return {
    version: 1,
    sessionId,
    status: "active",
    startedAt: now,
    updatedAt: now,
    region,
    cachedTokensTotal: 0,
    calls: [],
    summary,
    byModel,
  }
}

export class ClaudeSessionStore {
  private readonly dataDir: string
  private readonly defaultRegion: string
  private readonly estimateOptions?: EstimateEmissionsOptions

  constructor(options: SessionStoreOptions = {}) {
    this.dataDir = options.dataDir ?? getClaudeDataDir()
    this.defaultRegion = options.defaultRegion ?? "world-average"
    this.estimateOptions = options.estimateOptions
  }

  private getSessionPath(sessionId: string): string {
    return getSessionFilePath(sessionId, this.dataDir)
  }

  async readSession(sessionId: string): Promise<ClaudeSessionRecord | null> {
    const filePath = this.getSessionPath(sessionId)
    try {
      const content = await readFile(filePath, "utf8")
      const parsed = JSON.parse(content) as ClaudeSessionRecord
      if (parsed && parsed.sessionId === sessionId && Array.isArray(parsed.calls)) {
        return parsed
      }
      return null
    } catch {
      return null
    }
  }

  async initSession(metadata: {
    sessionId: string
    region?: string
    modelName?: string
    transcriptPath?: string
    cwd?: string
  }): Promise<ClaudeSessionRecord> {
    const filePath = this.getSessionPath(metadata.sessionId)
    return withFileLock(filePath, async () => {
      const now = new Date().toISOString()
      const existing = await this.readSession(metadata.sessionId)
      const record =
        existing ??
        createEmptyRecord(
          metadata.sessionId,
          metadata.region ?? this.defaultRegion,
          now,
        )

      record.updatedAt = now
      record.status = "active"
      if (metadata.region) {
        record.region = metadata.region
      }
      if (metadata.modelName) {
        record.lastModel = metadata.modelName
      }
      if (metadata.transcriptPath) {
        record.transcriptPath = metadata.transcriptPath
      }
      if (metadata.cwd) {
        record.cwd = metadata.cwd
      }

      await atomicWriteJson(filePath, record)
      return record
    })
  }

  async syncCalls(
    sessionId: string,
    extractedCalls: readonly ExtractedInferenceCall[],
    metadata: {
      region?: string
      modelName?: string
      transcriptPath?: string
      cwd?: string
      markCompleted?: boolean
      terminationReason?: string
    } = {},
  ): Promise<ClaudeSessionRecord> {
    const filePath = this.getSessionPath(sessionId)
    return withFileLock(filePath, async () => {
      const now = new Date().toISOString()
      const existing = await this.readSession(sessionId)
      const record =
        existing ??
        createEmptyRecord(
          sessionId,
          metadata.region ?? this.defaultRegion,
          now,
        )

      if (metadata.region) {
        record.region = metadata.region
      }
      if (metadata.modelName) {
        record.lastModel = metadata.modelName
      }
      if (metadata.transcriptPath) {
        record.transcriptPath = metadata.transcriptPath
      }
      if (metadata.cwd) {
        record.cwd = metadata.cwd
      }

      const indexByCallId = new Map<string, number>()
      for (let i = 0; i < record.calls.length; i += 1) {
        const id = record.calls[i]?.callId
        if (typeof id === "string") {
          indexByCallId.set(id, i)
        }
      }

      for (const call of extractedCalls) {
        const existingIndex = indexByCallId.get(call.callId)
        if (existingIndex !== undefined) {
          const prev = record.calls[existingIndex]
          // If a streaming entry was superseded by a final entry with higher token counts, update it.
          const newTotal = call.tokens.inputTokens + call.tokens.outputTokens
          if (prev && newTotal > prev.tokens.total) {
            record.calls[existingIndex] = estimateInferenceCall(call, {
              region: record.region,
              estimateOptions: this.estimateOptions,
            })
            record.lastModel = call.model
          }
          continue
        }

        const estimate = estimateInferenceCall(call, {
          region: record.region,
          estimateOptions: this.estimateOptions,
        })
        indexByCallId.set(call.callId, record.calls.length)
        record.calls.push(estimate)
        record.cachedTokensTotal += call.tokens.cachedTokens
        record.lastModel = call.model
      }

      const { summary, byModel } = aggregateSessionCalls(record.calls)
      record.summary = summary
      record.byModel = byModel
      record.updatedAt = now

      if (metadata.markCompleted) {
        record.status = "completed"
        record.completedAt = now
        if (metadata.terminationReason) {
          record.terminationReason = metadata.terminationReason
        }
      }

      await atomicWriteJson(filePath, record)
      return record
    })
  }

  async listSessions(): Promise<ClaudeSessionRecord[]> {
    const dir = getSessionsDir(this.dataDir)
    await mkdir(dir, { recursive: true })
    const entries = await readdir(dir)
    const records: ClaudeSessionRecord[] = []

    for (const entry of entries) {
      if (!entry.endsWith(".json")) {
        continue
      }
      try {
        const content = await readFile(`${dir}/${entry}`, "utf8")
        const parsed = JSON.parse(content) as ClaudeSessionRecord
        if (parsed && typeof parsed.sessionId === "string" && Array.isArray(parsed.calls)) {
          records.push(parsed)
        }
      } catch {
        // Ignore corrupt or partial non-session files.
      }
    }

    records.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    return records
  }

  async getLatestSession(): Promise<ClaudeSessionRecord | null> {
    const sessions = await this.listSessions()
    return sessions[0] ?? null
  }
}
