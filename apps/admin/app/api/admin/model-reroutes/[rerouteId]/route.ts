import { NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import { getRerouteById, updateReroute, deleteReroute, toggleRerouteStatus, checkRerouteLoop, createAdminAction } from "@playkit/db"
import { captureApiError } from "@playkit/common/sentry"

// GET /api/admin/model-reroutes/[rerouteId] - 获取单个重路由规则
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ rerouteId: string }> }
) {
  try {
    await requirePlatformRole(["administrator", "super_admin", "creator"])
    const { rerouteId } = await params

    const reroute = await getRerouteById(rerouteId)

    if (!reroute) {
      return NextResponse.json({ error: "Reroute not found" }, { status: 404 })
    }

    return NextResponse.json(reroute)
  } catch (error: any) {
    if (error.message === "Insufficient permissions") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 })
    }
    console.error("[API] Error fetching reroute:", error)
    await captureApiError(error, "/api/admin/model-reroutes/[rerouteId]", "GET")
    return NextResponse.json({ error: "Failed to fetch reroute" }, { status: 500 })
  }
}

// PUT /api/admin/model-reroutes/[rerouteId] - 更新重路由规则
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ rerouteId: string }> }
) {
  try {
    const { userId, userRole } = await requirePlatformRole(["administrator", "super_admin", "creator"])
    const { rerouteId } = await params

    const body = await request.json()
    const { sourceModelName, targetModelName, reason, isActive, action } = body

    // 如果是切换状态操作
    if (action === "toggle") {
      const reroute = await toggleRerouteStatus(rerouteId)

      if (!reroute) {
        return NextResponse.json({ error: "Reroute not found" }, { status: 404 })
      }

      await createAdminAction(userId, "model_reroute_toggle", "model_reroute", rerouteId, {
        actorRole: userRole,
        isActive: reroute.is_active,
      })

      return NextResponse.json(reroute)
    }

    // 常规更新
    const updates: any = {}

    if (sourceModelName !== undefined) {
      updates.sourceModelName = sourceModelName
    }
    if (targetModelName !== undefined) {
      updates.targetModelName = targetModelName
    }
    if (reason !== undefined) {
      updates.reason = reason
    }
    if (isActive !== undefined) {
      updates.isActive = isActive
    }

    // 验证源和目标不能相同
    if (sourceModelName && targetModelName && sourceModelName === targetModelName) {
      return NextResponse.json(
        { error: "Source and target model names cannot be the same" },
        { status: 400 }
      )
    }

    // 如果更新了 sourceModelName 或 targetModelName，检测是否会造成循环
    if (sourceModelName !== undefined || targetModelName !== undefined) {
      // 先获取当前的 reroute 信息
      const currentReroute = await getRerouteById(rerouteId)
      if (!currentReroute) {
        return NextResponse.json({ error: "Reroute not found" }, { status: 404 })
      }

      // 确定最终的 sourceModelName 和 targetModelName
      const finalSourceModel = sourceModelName !== undefined ? sourceModelName : currentReroute.source_model_name
      const finalTargetModel = targetModelName !== undefined ? targetModelName : currentReroute.target_model_name

      // 检测循环，排除当前记录
      const loopCheck = await checkRerouteLoop(finalSourceModel, finalTargetModel, rerouteId)
      if (loopCheck.hasLoop) {
        return NextResponse.json(
          {
            error: "This update would create a loop in the model resolution chain",
            loopPath: loopCheck.loopPath,
            message: "模型解析配置不正确，此配置会导致循环解析"
          },
          { status: 400 }
        )
      }
    }

    const reroute = await updateReroute(rerouteId, updates)

    if (!reroute) {
      return NextResponse.json({ error: "Reroute not found" }, { status: 404 })
    }

    await createAdminAction(userId, "model_reroute_update", "model_reroute", rerouteId, {
      actorRole: userRole,
      updatedFields: Object.keys(updates),
    })

    return NextResponse.json(reroute)
  } catch (error: any) {
    if (error.message === "Insufficient permissions") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 })
    }
    console.error("[API] Error updating reroute:", error)
    await captureApiError(error, "/api/admin/model-reroutes/[rerouteId]", "PUT")
    return NextResponse.json({ error: "Failed to update reroute" }, { status: 500 })
  }
}

// DELETE /api/admin/model-reroutes/[rerouteId] - 删除重路由规则
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ rerouteId: string }> }
) {
  try {
    const { userId, userRole } = await requirePlatformRole(["administrator", "super_admin", "creator"])
    const { rerouteId } = await params

    const success = await deleteReroute(rerouteId)

    if (!success) {
      return NextResponse.json({ error: "Reroute not found" }, { status: 404 })
    }

    await createAdminAction(userId, "model_reroute_delete", "model_reroute", rerouteId, {
      actorRole: userRole,
    })

    return NextResponse.json({ success: true })
  } catch (error: any) {
    if (error.message === "Insufficient permissions") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 })
    }
    console.error("[API] Error deleting reroute:", error)
    await captureApiError(error, "/api/admin/model-reroutes/[rerouteId]", "DELETE")
    return NextResponse.json({ error: "Failed to delete reroute" }, { status: 500 })
  }
}
