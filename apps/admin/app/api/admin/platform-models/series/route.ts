import { type NextRequest, NextResponse } from "next/server"
import { db } from "@playkit/db"
import { sql, isNotNull, ne } from "@playkit/db/orm"
import { platform_model_templates } from "@playkit/db/schema"
import { requireRole } from "@playkit/auth/server"
import { ERROR_CODES } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

export async function GET(request: NextRequest) {
  try {
    await requireRole(["developer", "maintainer", "administrator", "super_admin", "creator"])

    // 获取所有唯一的 series 值，排除空字符串
    const result = await db
      .selectDistinct({ series: platform_model_templates.series })
      .from(platform_model_templates)
      .where(
        sql`${platform_model_templates.series} IS NOT NULL AND ${platform_model_templates.series} != ''`
      )
      .orderBy(platform_model_templates.series)

    const series = result.map((row) => row.series)
    
    return NextResponse.json({ series })
  } catch (error) {
    console.error("[SERVER] Failed to fetch platform model series:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: "Access denied", code: ERROR_CODES.AUTH_UNAUTHORIZED },
        { status: 403 },
      )
    }
    await captureApiError(error, "/api/admin/platform-models/series", "GET")
    return NextResponse.json(
      { error: "Internal server error", code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}