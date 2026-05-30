import { NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import {
  getAllProviderKeys,
  createProviderKey,
  getKeyVaultStats
} from "@playkit/db"
import { captureApiError } from "@playkit/common/sentry"

// GET /api/admin/key-vault - 获取所有密钥或统计信息
export async function GET(request: NextRequest) {
  try {
    console.log("[KEY-VAULT] GET request received")
    const { userId, userRole } = await requirePlatformRole(["administrator", "super_admin", "creator"])
    console.log("[KEY-VAULT] Auth successful, userId:", userId, "role:", userRole)

    const { searchParams } = new URL(request.url)
    const type = searchParams.get("type")
    const provider = searchParams.get("provider")
    console.log("[KEY-VAULT] Request type:", type, "provider:", provider)

    if (type === "stats") {
      // 返回统计信息
      console.log("[KEY-VAULT] Fetching stats...")
      const stats = await getKeyVaultStats()
      console.log("[KEY-VAULT] Stats fetched:", stats)
      return NextResponse.json(stats)
    } else {
      // 返回所有密钥列表
      console.log("[KEY-VAULT] Fetching keys...")
      const keys = await getAllProviderKeys()

      // 如果指定了 provider，则过滤结果
      const filteredKeys = provider
        ? keys.filter(key => key.provider === provider)
        : keys

      console.log("[KEY-VAULT] Keys fetched, count:", filteredKeys.length)
      return NextResponse.json(filteredKeys)
    }

  } catch (error) {
    console.error("[KEY-VAULT] GET error:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: "Administrator role required" },
        { status: 403 }
      )
    }
    await captureApiError(error, "/api/admin/key-vault", "GET")
    return NextResponse.json(
      { error: "Failed to fetch key vault data" },
      { status: 500 }
    )
  }
}

// POST /api/admin/key-vault - 创建新的provider密钥
export async function POST(request: NextRequest) {
  try {
    console.log("[KEY-VAULT] POST request received")
    const { userId, userRole } = await requirePlatformRole(["administrator", "super_admin", "creator"])
    console.log("[KEY-VAULT] POST Auth successful, userId:", userId, "role:", userRole)

    const body = await request.json()
    const { provider, keyName, description, apiKey, expiresAt } = body

    // 验证必需字段
    if (!provider || !keyName || !apiKey) {
      return NextResponse.json(
        { error: "Provider, keyName, and apiKey are required" },
        { status: 400 }
      )
    }

    // 创建新密钥
    const newKey = await createProviderKey({
      provider,
      keyName,
      description: description || "",
      apiKey,
      expiresAt,
      adminUserId: userId
    })

    return NextResponse.json(newKey)

  } catch (error) {
    console.error("[KEY-VAULT] POST error:", error)

    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: "Administrator role required" },
        { status: 403 }
      )
    }

    // 检查是否是重复密钥错误
    if (error instanceof Error && error.message.includes("已存在")) {
      return NextResponse.json(
        { error: error.message },
        { status: 409 }
      )
    }

    await captureApiError(error, "/api/admin/key-vault", "POST")
    return NextResponse.json(
      { error: "Failed to create provider key" },
      { status: 500 }
    )
  }
}