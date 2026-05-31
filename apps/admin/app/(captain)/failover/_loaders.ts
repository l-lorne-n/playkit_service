import "server-only"

import {
  getAvailableTemplatesForGlobalLastResort,
  getFailoverStats,
  getFullFailoverConfig,
  getRecentFailoverEvents,
} from "@playkit/db"
import {
  getCircuitBreakerConfig,
  getOpenCircuits,
} from "@/lib/ai/circuit-breaker"
import type {
  AvailableFailoverTemplatesByType,
  FailoverDashboard,
  FailoverEventView,
  FailoverStatsView,
  GlobalLastResortView,
  ModelTypeKey,
  StatsRange,
} from "./_types"

const STATS_RANGE_MS: Record<StatsRange, number> = {
  "1h": 60 * 60 * 1000,
  "24h": 24 * 60 * 60 * 1000,
  "7d": 7 * 24 * 60 * 60 * 1000,
  "30d": 30 * 24 * 60 * 60 * 1000,
}

function parseStatsRange(value: string | undefined | null): StatsRange {
  if (value === "1h" || value === "24h" || value === "7d" || value === "30d") {
    return value
  }
  return "24h"
}

export async function loadFailoverDashboard(params: {
  statsRange?: string | null
  eventLimit?: number
}): Promise<FailoverDashboard> {
  const statsRange = parseStatsRange(params.statsRange)
  const eventLimit = Math.min(Math.max(params.eventLimit ?? 50, 1), 500)

  const now = new Date()
  const startTime = new Date(now.getTime() - STATS_RANGE_MS[statsRange])

  const [dbConfig, runtimeCb, openCircuits, stats, events, templates] =
    await Promise.all([
      getFullFailoverConfig(),
      getCircuitBreakerConfig(),
      getOpenCircuits(),
      getFailoverStats({ startTime, endTime: now }),
      getRecentFailoverEvents({ limit: eventLimit }),
      getAvailableTemplatesForGlobalLastResort(),
    ])

  const glr: GlobalLastResortView = {
    enabled: dbConfig.globalLastResort.enabled,
    byModelType: {
      text: {
        templateId: dbConfig.globalLastResort.by_model_type.text.template_id,
        modelName: dbConfig.globalLastResort.by_model_type.text.model_name,
      },
      image: {
        templateId: dbConfig.globalLastResort.by_model_type.image.template_id,
        modelName: dbConfig.globalLastResort.by_model_type.image.model_name,
      },
      transcription: {
        templateId:
          dbConfig.globalLastResort.by_model_type.transcription.template_id,
        modelName:
          dbConfig.globalLastResort.by_model_type.transcription.model_name,
      },
      tts: {
        templateId: dbConfig.globalLastResort.by_model_type.tts.template_id,
        modelName: dbConfig.globalLastResort.by_model_type.tts.model_name,
      },
      "3d": {
        templateId: dbConfig.globalLastResort.by_model_type["3d"].template_id,
        modelName: dbConfig.globalLastResort.by_model_type["3d"].model_name,
      },
    },
  }

  const statsView: FailoverStatsView = {
    totalEvents: stats.totalEvents,
    successCount: stats.successCount,
    failureCount: stats.failureCount,
    successRate: stats.successRate,
    avgAttempts: stats.avgAttempts,
    avgLatencyMs: stats.avgLatencyMs,
    byEventType: stats.byEventType,
    byErrorCategory: stats.byErrorCategory,
    byModelType: stats.byModelType,
    topFailingModels: stats.topFailingModels.map((m) => ({
      model: m.model,
      failures: m.failures,
      modelType: m.modelType,
    })),
  }

  const eventsView: FailoverEventView[] = events.map((e) => ({
    id: e.id,
    requestId: e.requestId,
    gameId: e.gameId ?? null,
    originalModel: e.originalModel,
    actualModel: e.actualModel,
    modelType: e.modelType,
    eventType: e.eventType,
    success: e.success,
    totalAttempts: e.totalAttempts,
    totalLatencyMs: e.totalLatencyMs,
    createdAt: e.createdAt,
  }))

  const availableTemplates: AvailableFailoverTemplatesByType = {
    text: (templates.text ?? []).map((t) => ({
      id: t.id,
      modelName: t.model_name,
      provider: t.provider,
    })),
    image: (templates.image ?? []).map((t) => ({
      id: t.id,
      modelName: t.model_name,
      provider: t.provider,
    })),
    transcription: (templates.transcription ?? []).map((t) => ({
      id: t.id,
      modelName: t.model_name,
      provider: t.provider,
    })),
    tts: (templates.tts ?? []).map((t) => ({
      id: t.id,
      modelName: t.model_name,
      provider: t.provider,
    })),
    "3d": (templates["3d"] ?? []).map((t) => ({
      id: t.id,
      modelName: t.model_name,
      provider: t.provider,
    })),
  }

  const modelTypeKeys: ModelTypeKey[] = ["text", "image", "transcription", "tts", "3d"]
  // Ensure every model type key is present
  for (const k of modelTypeKeys) {
    if (!availableTemplates[k]) availableTemplates[k] = []
  }

  return {
    circuitBreakerDb: {
      enabled: dbConfig.circuitBreaker.enabled,
      failureThreshold: dbConfig.circuitBreaker.failure_threshold,
      resetTimeoutMs: dbConfig.circuitBreaker.reset_timeout_ms,
      halfOpenMaxAttempts: dbConfig.circuitBreaker.half_open_max_attempts,
    },
    circuitBreakerRuntime: {
      enabled: dbConfig.circuitBreaker.enabled,
      failureThreshold: runtimeCb.failureThreshold,
      resetTimeoutMs: runtimeCb.resetTimeoutMs,
      halfOpenMaxAttempts: runtimeCb.halfOpenMaxAttempts,
    },
    globalLastResort: glr,
    openCircuits,
    stats: statsView,
    events: eventsView,
    availableTemplates,
    statsRange,
  }
}
