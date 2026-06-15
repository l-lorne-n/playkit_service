import { NextRequest, NextResponse } from "next/server"
import { auth } from "@clerk/nextjs/server"
import { getDeveloperRechargeRecords } from "@playkit/db"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"
import { requireWalletScope } from "@/utils/wallet-scope"

export async function GET(request: NextRequest) {
  try {
    const { userId } = await auth()

    if (!userId) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.UNAUTHORIZED), code: ERROR_CODES.UNAUTHORIZED }, { status: 401 })
    }

    const scope = await requireWalletScope("wallet:read")
    if (!scope.ok) {
      return NextResponse.json({ error: scope.message, code: scope.code }, { status: scope.status })
    }
    const { ownerId } = scope.ctx

    const searchParams = request.nextUrl.searchParams
    const limit = Math.min(Number.parseInt(searchParams.get("limit") || "20"), 100)
    const offset = Number.parseInt(searchParams.get("offset") || "0")

    const records = await getDeveloperRechargeRecords(ownerId, limit, offset)
    
    return NextResponse.json({ records })
  } catch (error) {
    console.error("Error fetching recharge records:", error)
    await captureApiError(error, "/api/developer/recharge-records", "GET")
    return NextResponse.json(
      { error: "Failed to fetch recharge records" },
      { status: 500 }
    )
  }
}
