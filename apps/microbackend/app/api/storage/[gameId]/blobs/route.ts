import { NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@/lib/utils/roles"
import { getOwnerContext } from "@/lib/utils/owner"
import { listBlobs } from "@/lib/microbackend/storage/blob-store"
import { captureApiError } from "@playkit/common/sentry"

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ gameId: string }> }
) {
  try {
    await requirePlatformRole(["developer", "maintainer", "administrator", "super_admin", "creator"])
    await getOwnerContext()
    const { gameId } = await params

    const searchParams = request.nextUrl.searchParams
    const prefix = searchParams.get('prefix') ?? undefined
    const limit = Number(searchParams.get('limit') ?? 50)

    const result = await listBlobs(gameId, { prefix, limit })
    return NextResponse.json(result)
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
    await captureApiError(error, `/api/storage/${(await params).gameId}/blobs`, "GET")
    return NextResponse.json({ error: "Failed to fetch blobs", code: "FETCH_FAILED" }, { status: 500 })
  }
}
