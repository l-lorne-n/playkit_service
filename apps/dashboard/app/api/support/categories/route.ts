import { NextRequest, NextResponse } from "next/server"
import { getTicketCategories } from "@playkit/db"
import { captureApiError } from "@playkit/common/sentry"

// GET /api/support/categories - 获取工单分类列表
export async function GET(request: NextRequest) {
  try {
    const categories = await getTicketCategories()

    return NextResponse.json({
      categories
    })

  } catch (error) {
    console.error("Failed to get categories:", error)
    await captureApiError(error, "/api/support/categories", "GET")
    return NextResponse.json(
      { error: "Failed to get categories" },
      { status: 500 }
    )
  }
}