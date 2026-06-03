/**
 * Individual Provider Health API
 *
 * GET - Get health info for a specific provider
 * DELETE - Reset health for a specific provider
 */

import { NextRequest, NextResponse } from "next/server"
import { auth } from "@clerk/nextjs/server"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"
import { requirePlatformRole } from "@playkit/auth/server"
import {
  getProviderHealthInfo,
  resetProviderHealth,
  createAdminAction,
} from "@playkit/db"

// GET - Get health info for a specific provider
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ templateId: string }> }
) {
  try {
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.UNAUTHORIZED) },
        { status: 401 }
      )
    }

    await requirePlatformRole(["maintainer", "administrator", "super_admin", "creator"])

    const { templateId } = await params
    const healthInfo = await getProviderHealthInfo(templateId)

    return NextResponse.json({
      templateId,
      ...healthInfo,
    })
  } catch (error) {
    console.error("[PROVIDER-HEALTH-API] Failed to get provider health:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: "Maintainer role required", code: ERROR_CODES.AUTH_UNAUTHORIZED },
        { status: 403 }
      )
    }
    await captureApiError(error, "/api/admin/provider-health/[templateId]", "GET")
    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR) },
      { status: 500 }
    )
  }
}

// DELETE - Reset health for a specific provider
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ templateId: string }> }
) {
  try {
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.UNAUTHORIZED) },
        { status: 401 }
      )
    }

    await requirePlatformRole(["maintainer", "administrator", "super_admin", "creator"])

    const { templateId } = await params
    await resetProviderHealth(templateId)

    await createAdminAction(userId, "provider_health_reset", "model_template", templateId, {})

    return NextResponse.json({
      success: true,
      templateId,
    })
  } catch (error) {
    console.error("[PROVIDER-HEALTH-API] Failed to reset provider health:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: "Maintainer role required", code: ERROR_CODES.AUTH_UNAUTHORIZED },
        { status: 403 }
      )
    }
    await captureApiError(error, "/api/admin/provider-health/[templateId]", "DELETE")
    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR) },
      { status: 500 }
    )
  }
}
