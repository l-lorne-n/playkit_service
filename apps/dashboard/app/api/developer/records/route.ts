import { NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@/utils/roles"
import { getDeveloperRecords } from "@playkit/db"
import { captureApiError } from "@playkit/common/sentry"
import { requireWalletScope } from "@/utils/wallet-scope"

// GET - 获取开发者消费记录
export async function GET(request: NextRequest) {
  try {
    await requirePlatformRole(["developer", "maintainer", "administrator", "super_admin", "creator"])

    const scope = await requireWalletScope("wallet:read")
    if (!scope.ok) {
      return NextResponse.json({ error: scope.message, code: scope.code }, { status: scope.status })
    }
    const { ownerId } = scope.ctx

    const { searchParams } = new URL(request.url)
    const limit = Math.min(parseInt(searchParams.get("limit") || "50"), 100)
    const offset = Math.max(parseInt(searchParams.get("offset") || "0"), 0)

    const records = await getDeveloperRecords(ownerId, limit, offset)

    return NextResponse.json({ records })
  } catch (error) {
    console.error("Error getting developer records:", error)
    await captureApiError(error, "/api/developer/records", "GET")
    return NextResponse.json(
      { error: "Failed to get developer records" },
      { status: 500 }
    )
  }
}
