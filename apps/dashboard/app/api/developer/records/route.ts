import { NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@/utils/roles"
import { getDeveloperRecords } from "@playkit/db"
import { captureApiError } from "@playkit/common/sentry"
import { getOwnerContext } from "@/utils/owner"

// GET - 获取开发者消费记录
export async function GET(request: NextRequest) {
  try {
    const { userId, userRole } = await requirePlatformRole(["developer", "maintainer", "administrator", "super_admin", "creator"])

    // Get owner context (organization or personal workspace)
    const { ownerId } = await getOwnerContext()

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