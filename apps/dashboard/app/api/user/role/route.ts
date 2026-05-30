import { NextResponse } from "next/server"
import { getCurrentPlatformRole } from "@/utils/roles"
import { auth } from "@clerk/nextjs/server"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

export async function GET() {
  try {
    const { userId } = await auth()
    if (!userId) {
      console.error("[SERVER] Unauthorized access attempt to get user role")
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.UNAUTHORIZED), code: ERROR_CODES.UNAUTHORIZED }, { status: 401 })
    }

    const role = await getCurrentPlatformRole()
    return NextResponse.json({ role })
  } catch (error) {
    console.error("[SERVER] Failed to get user role:", error)
    await captureApiError(error, "/api/user/role", "GET")
    return NextResponse.json({ error: getErrorMessage(ERROR_CODES.FAILED_TO_GET_USER_ROLE), code: ERROR_CODES.FAILED_TO_GET_USER_ROLE }, { status: 500 })
  }
}
