import { NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import { getProviderKeys, getActiveProviderKeys } from "@playkit/db"
import { captureApiError } from "@playkit/common/sentry"

// GET /api/admin/key-vault/providers?provider=xxx&active_only=true - 获取指定provider的密钥
export async function GET(request: NextRequest) {
  try {
    console.log("[KEY-VAULT] PROVIDERS request received")
    const { userId, userRole } = await requirePlatformRole(["administrator", "super_admin", "creator"])
    console.log("[KEY-VAULT] PROVIDERS Auth successful, userId:", userId, "role:", userRole)

    const { searchParams } = new URL(request.url)
    const provider = searchParams.get("provider")
    const activeOnly = searchParams.get("active_only") === "true"

    if (!provider) {
      return NextResponse.json(
        { error: "Provider parameter is required" },
        { status: 400 }
      )
    }

    // 获取指定provider的密钥
    const keys = activeOnly 
      ? await getActiveProviderKeys(provider)
      : await getProviderKeys(provider)

    return NextResponse.json({
      provider,
      keys,
      total: keys.length,
      active: activeOnly ? keys.length : keys.filter(k => k.is_active).length
    })

  } catch (error) {
    console.error("[KEY-VAULT] PROVIDERS error:", error)

    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: "Administrator role required" },
        { status: 403 }
      )
    }

    await captureApiError(error, "/api/admin/key-vault/providers", "GET")
    return NextResponse.json(
      { error: "Failed to fetch provider keys" },
      { status: 500 }
    )
  }
}