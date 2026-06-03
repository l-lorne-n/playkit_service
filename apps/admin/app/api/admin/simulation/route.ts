/**
 * Provider Simulation API
 *
 * Manage simulated failures for testing circuit breaker and failover.
 *
 * GET  - Get all active simulations
 * POST - Enable simulation for a provider
 * DELETE - Clear all simulations
 */

import { NextRequest, NextResponse } from "next/server"
import { auth } from "@clerk/nextjs/server"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"
import { requirePlatformRole } from "@playkit/auth/server"
import { createAdminAction } from "@playkit/db"
import {
  getAllActiveSimulations,
  enableSimulation,
  clearAllSimulations,
  type SimulationMode,
} from "@/lib/ai/simulation"

// GET - Get all active simulations
export async function GET(request: NextRequest) {
  try {
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.UNAUTHORIZED) },
        { status: 401 }
      )
    }

    // Require maintainer+ role
    await requirePlatformRole(["maintainer", "administrator", "super_admin", "creator"])

    const simulations = await getAllActiveSimulations()

    return NextResponse.json({
      simulations,
      count: simulations.length,
    })
  } catch (error) {
    console.error("[SIMULATION-API] Failed to get simulations:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: "Maintainer role required", code: ERROR_CODES.AUTH_UNAUTHORIZED },
        { status: 403 }
      )
    }
    await captureApiError(error, "/api/admin/simulation", "GET")
    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR) },
      { status: 500 }
    )
  }
}

// POST - Enable simulation for a provider
export async function POST(request: NextRequest) {
  try {
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.UNAUTHORIZED) },
        { status: 401 }
      )
    }

    // Require maintainer+ role
    await requirePlatformRole(["maintainer", "administrator", "super_admin", "creator"])

    const body = await request.json()
    const { templateId, mode, errorType } = body as {
      templateId: string
      mode: SimulationMode
      errorType?: "server" | "auth" | "rate_limit"
    }

    if (!templateId) {
      return NextResponse.json(
        { error: "templateId is required" },
        { status: 400 }
      )
    }

    // Validate mode
    const validModes: SimulationMode[] = ["once", "5min", "10min", "60min"]
    if (!mode || !validModes.includes(mode)) {
      return NextResponse.json(
        { error: `mode must be one of: ${validModes.join(", ")}` },
        { status: 400 }
      )
    }

    const validErrorTypes = ["server", "auth", "rate_limit"] as const
    const resolvedErrorType = errorType && (validErrorTypes as readonly string[]).includes(errorType)
      ? errorType
      : "server"

    const config = await enableSimulation(templateId, mode, userId, resolvedErrorType)

    await createAdminAction(userId, "simulation_enable", "model_template", templateId, {
      mode,
      errorType: resolvedErrorType,
    })

    return NextResponse.json({
      success: true,
      simulation: config,
    })
  } catch (error) {
    console.error("[SIMULATION-API] Failed to enable simulation:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: "Maintainer role required", code: ERROR_CODES.AUTH_UNAUTHORIZED },
        { status: 403 }
      )
    }
    await captureApiError(error, "/api/admin/simulation", "POST")
    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR) },
      { status: 500 }
    )
  }
}

// DELETE - Clear all simulations
export async function DELETE(request: NextRequest) {
  try {
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.UNAUTHORIZED) },
        { status: 401 }
      )
    }

    // Require maintainer+ role
    await requirePlatformRole(["maintainer", "administrator", "super_admin", "creator"])

    const count = await clearAllSimulations()

    await createAdminAction(userId, "simulation_clear_all", "simulation", "all", {
      cleared: count,
    })

    return NextResponse.json({
      success: true,
      cleared: count,
    })
  } catch (error) {
    console.error("[SIMULATION-API] Failed to clear simulations:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: "Maintainer role required", code: ERROR_CODES.AUTH_UNAUTHORIZED },
        { status: 403 }
      )
    }
    await captureApiError(error, "/api/admin/simulation", "DELETE")
    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR) },
      { status: 500 }
    )
  }
}
