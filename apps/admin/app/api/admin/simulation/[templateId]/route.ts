/**
 * Individual Provider Simulation API
 *
 * GET - Get simulation config for a specific provider
 * DELETE - Disable simulation for a specific provider
 */

import { NextRequest, NextResponse } from "next/server"
import { auth } from "@clerk/nextjs/server"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"
import { requirePlatformRole } from "@playkit/auth/server"
import { createAdminAction } from "@playkit/db"
import {
  getSimulationConfig,
  disableSimulation,
} from "@/lib/ai/simulation"

// GET - Get simulation config for a specific provider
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
    const config = await getSimulationConfig(templateId)

    return NextResponse.json({
      simulation: config,
    })
  } catch (error) {
    console.error("[SIMULATION-API] Failed to get simulation:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: "Maintainer role required", code: ERROR_CODES.AUTH_UNAUTHORIZED },
        { status: 403 }
      )
    }
    await captureApiError(error, "/api/admin/simulation/[templateId]", "GET")
    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR) },
      { status: 500 }
    )
  }
}

// DELETE - Disable simulation for a specific provider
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
    await disableSimulation(templateId)

    await createAdminAction(userId, "simulation_disable", "model_template", templateId, {})

    return NextResponse.json({
      success: true,
      templateId,
    })
  } catch (error) {
    console.error("[SIMULATION-API] Failed to disable simulation:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: "Maintainer role required", code: ERROR_CODES.AUTH_UNAUTHORIZED },
        { status: 403 }
      )
    }
    await captureApiError(error, "/api/admin/simulation/[templateId]", "DELETE")
    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR) },
      { status: 500 }
    )
  }
}
