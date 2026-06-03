import { NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import { createReroute, getReroutes, getRerouteStats, checkRerouteLoop, createAdminAction } from "@playkit/db"
import { captureApiError } from "@playkit/common/sentry"

// GET /api/admin/model-reroutes - 获取所有重路由规则
export async function GET(request: NextRequest) {
  try {
    await requirePlatformRole(["administrator", "super_admin", "creator"])

    const { searchParams } = new URL(request.url)
    const isActive = searchParams.get("isActive")
    const sourceModelName = searchParams.get("sourceModelName")
    const includeStats = searchParams.get("includeStats") === "true"
    const limit = parseInt(searchParams.get("limit") || "100")
    const offset = parseInt(searchParams.get("offset") || "0")

    const filters: any = { limit, offset }

    if (isActive !== null) {
      filters.isActive = isActive === "true"
    }

    if (sourceModelName) {
      filters.sourceModelName = sourceModelName
    }

    const reroutes = await getReroutes(filters)

    const response: any = { reroutes }

    if (includeStats) {
      const stats = await getRerouteStats()
      response.stats = stats
    }

    return NextResponse.json(response)
  } catch (error: any) {
    if (error.message === "Insufficient permissions") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 })
    }
    console.error("[API] Error fetching reroutes:", error)
    await captureApiError(error, "/api/admin/model-reroutes", "GET")
    return NextResponse.json({ error: "Failed to fetch reroutes" }, { status: 500 })
  }
}

// POST /api/admin/model-reroutes - 创建新的重路由规则
export async function POST(request: NextRequest) {
  try {
    const { userId, userRole } = await requirePlatformRole(["administrator", "super_admin", "creator"])

    const body = await request.json()
    const { sourceModelName, targetModelName, reason, isActive = true } = body

    if (!sourceModelName || !targetModelName) {
      return NextResponse.json(
        { error: "Source and target model names are required" },
        { status: 400 }
      )
    }

    if (sourceModelName === targetModelName) {
      return NextResponse.json(
        { error: "Source and target model names cannot be the same" },
        { status: 400 }
      )
    }

    // 检测是否会造成循环
    const loopCheck = await checkRerouteLoop(sourceModelName, targetModelName)
    if (loopCheck.hasLoop) {
      return NextResponse.json(
        {
          error: "This reroute would create a loop in the model resolution chain",
          loopPath: loopCheck.loopPath,
          message: "模型解析配置不正确，此配置会导致循环解析"
        },
        { status: 400 }
      )
    }

    const reroute = await createReroute(
      sourceModelName,
      targetModelName,
      reason || null,
      userId,
      isActive
    )

    await createAdminAction(userId, "model_reroute_create", "model_reroute", reroute.id, {
      actorRole: userRole,
      sourceModelName,
      targetModelName,
      isActive,
    })

    return NextResponse.json(reroute, { status: 201 })
  } catch (error: any) {
    if (error.message === "Insufficient permissions") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 })
    }
    console.error("[API] Error creating reroute:", error)
    await captureApiError(error, "/api/admin/model-reroutes", "POST")
    return NextResponse.json({ error: "Failed to create reroute" }, { status: 500 })
  }
}
