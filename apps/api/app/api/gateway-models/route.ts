// 获取 AI Gateway 可用模型列表
import { NextRequest, NextResponse } from "next/server"
import { auth } from "@clerk/nextjs/server"
import { gateway } from "@ai-sdk/gateway"

export async function GET(request: NextRequest) {
  try {
    // 验证用户登录
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // 从 AI SDK Gateway 获取可用模型
    const { models } = await gateway.getAvailableModels()

    // 按模型类型分类
    const textModels = models
      .filter((m) => m.modelType === "language")
      .map((m) => ({
        id: m.id,
        name: m.name,
        description: m.description || null,
        modelType: "language",
      }))

    const imageModels = models
      .filter((m) => m.modelType === "image")
      .map((m) => ({
        id: m.id,
        name: m.name,
        description: m.description || null,
        modelType: "image",
      }))

    // 其他类型的模型
    const otherModels = models
      .filter((m) => m.modelType !== "language" && m.modelType !== "image")
      .map((m) => ({
        id: m.id,
        name: m.name,
        description: m.description || null,
        modelType: m.modelType || "other",
      }))

    return NextResponse.json({
      textModels,
      imageModels,
      otherModels,
      total: models.length,
    })
  } catch (error) {
    console.error("[Gateway Models] Error fetching models:", error)
    return NextResponse.json(
      { error: "Failed to fetch available models" },
      { status: 500 }
    )
  }
}

