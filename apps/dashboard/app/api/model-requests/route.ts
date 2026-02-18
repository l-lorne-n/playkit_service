// 模型呼唤请求 API
import { NextRequest, NextResponse } from "next/server"
import { auth } from "@clerk/nextjs/server"
import {
  createModelRequest,
  canUserSubmitRequest,
  getUserModelRequests,
} from "@playkit/db"

// 获取用户的模型呼唤请求
export async function GET(request: NextRequest) {
  try {
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const requests = await getUserModelRequests(userId)
    const { allowed, remainingCount } = await canUserSubmitRequest(userId)

    return NextResponse.json({
      requests,
      canSubmit: allowed,
      remainingCount,
    })
  } catch (error) {
    console.error("[Model Requests] Error fetching requests:", error)
    return NextResponse.json(
      { error: "Failed to fetch model requests" },
      { status: 500 }
    )
  }
}

// 提交模型呼唤请求
export async function POST(request: NextRequest) {
  try {
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // 检查用户是否可以提交
    const { allowed, remainingCount } = await canUserSubmitRequest(userId)
    if (!allowed) {
      return NextResponse.json(
        {
          error: "Rate limit exceeded",
          message: "您在最近3天内已提交了4个模型呼唤请求，请稍后再试",
          remainingCount: 0,
        },
        { status: 429 }
      )
    }

    const body = await request.json()
    const { modelId, modelName, modelType, isCustom, reason } = body

    // 验证必填字段
    if (!modelId || !modelName) {
      return NextResponse.json(
        { error: "Missing required fields: modelId, modelName" },
        { status: 400 }
      )
    }

    // 创建请求记录
    const modelRequest = await createModelRequest({
      user_id: userId,
      model_id: modelId,
      model_name: modelName,
      model_type: modelType || null,
      is_custom: isCustom || false,
      reason: reason || null,
    })

    return NextResponse.json({
      success: true,
      request: modelRequest,
      remainingCount: remainingCount - 1,
    })
  } catch (error) {
    console.error("[Model Requests] Error creating request:", error)
    return NextResponse.json(
      { error: "Failed to create model request" },
      { status: 500 }
    )
  }
}

