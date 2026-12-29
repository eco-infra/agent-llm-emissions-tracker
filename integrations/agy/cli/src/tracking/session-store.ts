import { mkdir, readdir, readFile } from "node:fs/promises"
import type {
  EmissionsEstimateResult,
  EstimateEmissionsOptions,
  SessionAggregateResult,
} from "@eco-infra/light-llm-emissions-calculation-engine"
import { atomicWriteJson, withFileLock } from "../utils/atomic-write.js"
import { getAgyDataDir, getSessionFilePath, getSessionsDir } from "../utils/paths.js"
import { aggregateSessionCalls, type ModelBreakdownEntry } from "./aggregation.js"
import { estimateInferenceCall } from "./emissions-tracker.js"
import type { ExtractedInferenceCall } from "./token-extractor.js"

export type SessionStatus = "active" | "completed"

export interface AgySessionRecord {
  version: 1
  conversationId: string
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
  conversationId: string,
  region: string,
  now: string,
): AgySessionRecord {
  const { summary, byModel } = aggregateSessionCalls([])
  return {
    version: 1,
    conversationId,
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

export class AgySessionStore {
  private readonly dataDir: string
  private readonly defaultRegion: string
  private readonly estimateOptions?: EstimateEmissionsOptions

  constructor(options: SessionStoreOptions = {}) {
    this.dataDir = options.dataDir ?? getAgyDataDir()
    this.defaultRegion = options.defaultRegion ?? "world-average"
    this.estimateOptions = options.estimateOptions
  }

  private getSessionPath(conversationId: string): string {
    return getSessionFilePath(conversationId, this.dataDir)
  }

  async readSession(conversationId: string): Promise<AgySessionRecord | null> {
    const filePath = this.getSessionPath(conversationId)
    try {
      const content = await readFile(filePath, "utf8")
      const parsed = JSON.parse(content) as AgySessionRecord
      if (parsed && parsed.conversationId === conversationId && Array.isArray(parsed.calls)) {
        return parsed
      }
      return null
    } catch {
      return null
    }
  }

  async initSession(metadata: {
    conversationId: string
    region?: string
    modelName?: string
    transcriptPath?: string
    cwd?: string
  }): Promise<AgySessionRecord> {
    const filePath = this.getSessionPath(metadata.conversationId)
    return withFileLock(filePath, async () => {
      const now = new Date().toISOString()
      const existing = await this.readSession(metadata.conversationId)
      const record =
        existing ??
        createEmptyRecord(
          metadata.conversationId,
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
    conversationId: string,
    extractedCalls: readonly ExtractedInferenceCall[],
    metadata: {
      region?: string
      modelName?: string
      transcriptPath?: string
      cwd?: string
      markCompleted?: boolean
      terminationReason?: string
    } = {},
  ): Promise<AgySessionRecord> {
    const filePath = this.getSessionPath(conversationId)
    return withFileLock(filePath, async () => {
      const now = new Date().toISOString()
      const existing = await this.readSession(conversationId)
      const record =
        existing ??
        createEmptyRecord(
          conversationId,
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

      const existingCallIds = new Set(
        record.calls.map((c) => c.callId).filter((id): id is string => typeof id === "string"),
      )

      for (const call of extractedCalls) {
        if (existingCallIds.has(call.callId)) {
          continue
        }
        existingCallIds.add(call.callId)

        const estimate = estimateInferenceCall(call, {
          region: record.region,
          estimateOptions: this.estimateOptions,
        })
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

  async listSessions(): Promise<AgySessionRecord[]> {
    const dir = getSessionsDir(this.dataDir)
    await mkdir(dir, { recursive: true })
    const entries = await readdir(dir)
    const records: AgySessionRecord[] = []

    for (const entry of entries) {
      if (!entry.endsWith(".json")) {
        continue
      }
      try {
        const content = await readFile(`${dir}/${entry}`, "utf8")
        const parsed = JSON.parse(content) as AgySessionRecord
        if (parsed && typeof parsed.conversationId === "string" && Array.isArray(parsed.calls)) {
          records.push(parsed)
        }
      } catch {
        // Ignore corrupt or partial non-session files.
      }
    }

    records.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    return records
  }

  async getLatestSession(): Promise<AgySessionRecord | null> {
    const sessions = await this.listSessions()
    return sessions[0] ?? null
  }
}
