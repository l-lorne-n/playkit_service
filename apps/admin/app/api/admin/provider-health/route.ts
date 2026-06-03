/**
 * Provider Health API
 *
 * GET  - Get health info for all providers in a group
 * DELETE - Reset health for all providers in a group
 */

import { NextRequest, NextResponse } from "next/server"
import { auth } from "@clerk/nextjs/server"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"
import { requirePlatformRole } from "@playkit/auth/server"
import {
  getGroupTemplates,
  getProviderHealthInfo,
  resetGroupHealth,
  createAdminAction,
} from "@playkit/db"
import { getCircuitBreakerDbConfig } from "@playkit/db"

// GET - Get health info for all providers in a group
export async function GET(request: NextRequest) {
  try {
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.UNAUTHORIZED) },
        { status: 401 }
      )
    }

    await requirePlatformRole(["maintainer", "administrator", "super_admin", "creator"])

    const { searchParams } = new URL(request.url)
    const groupId = searchParams.get("groupId")

    if (!groupId) {
      return NextResponse.json(
        { error: "groupId query parameter is required" },
        { status: 400 }
      )
    }

    const [templates, cbConfig] = await Promise.all([
      getGroupTemplates(groupId),
      getCircuitBreakerDbConfig(),
    ])

    const healthInfos = await Promise.all(
      templates.map(async (t) => ({
        templateId: t.id,
        provider: t.provider,
        modelName: t.model_name,
        weight: t.weight,
        ...await getProviderHealthInfo(t.id),
      }))
    )

    return NextResponse.json({
      groupId,
      providers: healthInfos,
      failureThreshold: cbConfig.failure_threshold,
    })
  } catch (error) {
    console.error("[PROVIDER-HEALTH-API] Failed to get health info:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: "Maintainer role required", code: ERROR_CODES.AUTH_UNAUTHORIZED },
        { status: 403 }
      )
    }
    await captureApiError(error, "/api/admin/provider-health", "GET")
    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR) },
      { status: 500 }
    )
  }
}

// DELETE - Reset health for all providers in a group
export async function DELETE(request: NextRequest) {
  try {
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.UNAUTHORIZED) },
        { status: 401 }
      )
    }

    await requirePlatformRole(["maintainer", "administrator", "super_admin", "creator"])

    const { searchParams } = new URL(request.url)
    const groupId = searchParams.get("groupId")

    if (!groupId) {
      return NextResponse.json(
        { error: "groupId query parameter is required" },
        { status: 400 }
      )
    }

    const count = await resetGroupHealth(groupId)

    await createAdminAction(userId, "provider_health_reset", "model_group", groupId, {
      resetCount: count,
    })

    return NextResponse.json({
      success: true,
      groupId,
      resetCount: count,
    })
  } catch (error) {
    console.error("[PROVIDER-HEALTH-API] Failed to reset group health:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: "Maintainer role required", code: ERROR_CODES.AUTH_UNAUTHORIZED },
        { status: 403 }
      )
    }
    await captureApiError(error, "/api/admin/provider-health", "DELETE")
    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR) },
      { status: 500 }
    )
  }
}
