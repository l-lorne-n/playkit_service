import { type NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import { ERROR_CODES } from "@playkit/common/errors"
import {
  getFullFailoverConfig,
  getGlobalLastResortConfig,
  setGlobalLastResort,
  setGlobalLastResortEnabled,
  setCircuitBreakerDbConfig,
  getAvailableTemplatesForGlobalLastResort,
  createAdminAction,
  ModelType,
} from "@playkit/db"
import {
  getCircuitBreakerConfig,
  setCircuitBreakerConfig,
  getOpenCircuits,
  resetModelCircuit,
  resetAllCircuits,
} from "@/lib/ai/circuit-breaker"
import { getFailoverStats, getRecentFailoverEvents } from "@playkit/db"
import { auth } from "@clerk/nextjs/server"

/**
 * GET /api/admin/failover-config
 * Fetch failover configuration and current status
 *
 * Query params:
 * - section: 'config' | 'stats' | 'events' | 'templates' (default: all)
 * - eventLimit: number (default: 50)
 * - statsRange: '1h' | '24h' | '7d' | '30d' (default: '24h')
 */
export async function GET(request: NextRequest) {
  try {
    await requirePlatformRole(["maintainer", "administrator", "super_admin", "creator"])

    const { searchParams } = new URL(request.url)
    const section = searchParams.get("section")
    const eventLimit = parseInt(searchParams.get("eventLimit") || "50")
    const statsRange = searchParams.get("statsRange") || "24h"

    // Calculate stats time range
    const now = new Date()
    let startTime: Date
    switch (statsRange) {
      case "1h":
        startTime = new Date(now.getTime() - 60 * 60 * 1000)
        break
      case "7d":
        startTime = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
        break
      case "30d":
        startTime = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)
        break
      default: // 24h
        startTime = new Date(now.getTime() - 24 * 60 * 60 * 1000)
    }

    // Fetch requested sections
    const response: Record<string, any> = {}

    if (!section || section === "config") {
      const [dbConfig, redisConfig, openCircuits] = await Promise.all([
        getFullFailoverConfig(),
        getCircuitBreakerConfig(),
        getOpenCircuits(),
      ])

      // Transform snake_case to camelCase for frontend
      const glr = dbConfig.globalLastResort
      response.config = {
        globalLastResort: {
          enabled: glr.enabled,
          byModelType: {
            text: { templateId: glr.by_model_type.text.template_id, modelName: glr.by_model_type.text.model_name },
            image: { templateId: glr.by_model_type.image.template_id, modelName: glr.by_model_type.image.model_name },
            transcription: { templateId: glr.by_model_type.transcription.template_id, modelName: glr.by_model_type.transcription.model_name },
            tts: { templateId: glr.by_model_type.tts.template_id, modelName: glr.by_model_type.tts.model_name },
            "3d": { templateId: glr.by_model_type["3d"].template_id, modelName: glr.by_model_type["3d"].model_name },
          },
        },
        circuitBreaker: {
          ...dbConfig.circuitBreaker,
          // Include live Redis config
          redis: redisConfig,
        },
        openCircuits,
      }
    }

    if (!section || section === "stats") {
      const stats = await getFailoverStats({
        startTime,
        endTime: now,
      })
      response.stats = stats
    }

    if (!section || section === "events") {
      const events = await getRecentFailoverEvents({
        limit: eventLimit,
      })
      response.events = events
    }

    if (!section || section === "templates") {
      const templates = await getAvailableTemplatesForGlobalLastResort()
      response.availableTemplates = templates
    }

    return NextResponse.json(response)
  } catch (error) {
    console.error("[ADMIN] Failed to fetch failover config:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: "Administrator role required", code: ERROR_CODES.AUTH_UNAUTHORIZED },
        { status: 403 }
      )
    }
    return NextResponse.json(
      { error: "Internal server error", code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}

/**
 * PUT /api/admin/failover-config
 * Update failover configuration
 *
 * Body:
 * - type: 'globalLastResort' | 'circuitBreaker' | 'resetCircuit'
 * - data: configuration data based on type
 */
export async function PUT(request: NextRequest) {
  try {
    await requirePlatformRole(["maintainer", "administrator", "super_admin", "creator"])

    const { userId } = await auth()
    const body = await request.json()
    const { type, data } = body

    if (!type || !data) {
      return NextResponse.json(
        { error: "Missing type or data", code: ERROR_CODES.MISSING_PARAMS },
        { status: 400 }
      )
    }

    switch (type) {
      case "globalLastResort": {
        // Update global last resort configuration
        // data: { enabled?: boolean, modelType?: ModelType, templateId?: string | null }
        if (data.enabled !== undefined) {
          await setGlobalLastResortEnabled(data.enabled, userId || undefined)
        }

        if (data.modelType && data.templateId !== undefined) {
          const validTypes: ModelType[] = ["text", "image", "transcription", "tts", "3d"]
          if (!validTypes.includes(data.modelType)) {
            return NextResponse.json(
              { error: "Invalid model type", code: ERROR_CODES.MISSING_PARAMS },
              { status: 400 }
            )
          }
          await setGlobalLastResort(data.modelType, data.templateId, userId || undefined)
        }

        break
      }

      case "circuitBreaker": {
        // Update circuit breaker configuration
        // data: { enabled?: boolean, failureThreshold?: number, resetTimeoutMs?: number, halfOpenMaxAttempts?: number }
        const updates: Record<string, any> = {}

        if (data.enabled !== undefined) updates.enabled = data.enabled
        if (data.failureThreshold !== undefined) {
          if (data.failureThreshold < 1 || data.failureThreshold > 100) {
            return NextResponse.json(
              { error: "failureThreshold must be between 1 and 100", code: ERROR_CODES.MISSING_PARAMS },
              { status: 400 }
            )
          }
          updates.failureThreshold = data.failureThreshold
        }
        if (data.resetTimeoutMs !== undefined) {
          if (data.resetTimeoutMs < 1000 || data.resetTimeoutMs > 600000) {
            return NextResponse.json(
              { error: "resetTimeoutMs must be between 1000 and 600000", code: ERROR_CODES.MISSING_PARAMS },
              { status: 400 }
            )
          }
          updates.resetTimeoutMs = data.resetTimeoutMs
        }
        if (data.halfOpenMaxAttempts !== undefined) {
          if (data.halfOpenMaxAttempts < 1 || data.halfOpenMaxAttempts > 10) {
            return NextResponse.json(
              { error: "halfOpenMaxAttempts must be between 1 and 10", code: ERROR_CODES.MISSING_PARAMS },
              { status: 400 }
            )
          }
          updates.halfOpenMaxAttempts = data.halfOpenMaxAttempts
        }

        if (Object.keys(updates).length > 0) {
          // Update both Redis and DB
          await Promise.all([
            setCircuitBreakerConfig(updates),
            setCircuitBreakerDbConfig(updates, userId || undefined),
          ])
        }

        break
      }

      case "resetCircuit": {
        // Reset a specific circuit or all circuits
        // data: { modelName?: string, resetAll?: boolean }
        if (data.resetAll) {
          const count = await resetAllCircuits()
          await createAdminAction(userId || "unknown", "failover_circuit_reset", "failover_config", "all", { resetAll: true, count })
          return NextResponse.json({ success: true, message: `Reset ${count} circuit keys` })
        }

        if (data.modelName) {
          await resetModelCircuit(data.modelName)
          await createAdminAction(userId || "unknown", "failover_circuit_reset", "failover_config", data.modelName, { modelName: data.modelName })
          return NextResponse.json({ success: true, message: `Reset circuit for ${data.modelName}` })
        }

        return NextResponse.json(
          { error: "Must specify modelName or resetAll", code: ERROR_CODES.MISSING_PARAMS },
          { status: 400 }
        )
      }

      default:
        return NextResponse.json(
          { error: "Invalid config type", code: ERROR_CODES.MISSING_PARAMS },
          { status: 400 }
        )
    }

    await createAdminAction(userId || "unknown", "failover_config_update", "failover_config", type, { type })

    // Return updated config
    const updatedConfig = await getFullFailoverConfig()
    const openCircuits = await getOpenCircuits()

    // Transform snake_case to camelCase for frontend
    const glr = updatedConfig.globalLastResort
    return NextResponse.json({
      success: true,
      config: {
        globalLastResort: {
          enabled: glr.enabled,
          byModelType: {
            text: { templateId: glr.by_model_type.text.template_id, modelName: glr.by_model_type.text.model_name },
            image: { templateId: glr.by_model_type.image.template_id, modelName: glr.by_model_type.image.model_name },
            transcription: { templateId: glr.by_model_type.transcription.template_id, modelName: glr.by_model_type.transcription.model_name },
            tts: { templateId: glr.by_model_type.tts.template_id, modelName: glr.by_model_type.tts.model_name },
            "3d": { templateId: glr.by_model_type["3d"].template_id, modelName: glr.by_model_type["3d"].model_name },
          },
        },
        circuitBreaker: updatedConfig.circuitBreaker,
        openCircuits,
      },
    })
  } catch (error) {
    console.error("[ADMIN] Failed to update failover config:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: "Administrator role required", code: ERROR_CODES.AUTH_UNAUTHORIZED },
        { status: 403 }
      )
    }
    return NextResponse.json(
      { error: "Internal server error", code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}
