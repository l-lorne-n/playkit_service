import { NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@/lib/utils/roles"
import { getOwnerContext } from "@/lib/utils/owner"
import { getBlobById, deleteBlob } from "@/lib/microbackend/storage/blob-store"
import { captureApiError } from "@playkit/common/sentry"

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ gameId: string; blobId: string }> }
) {
  try {
    await requirePlatformRole(["developer", "maintainer", "administrator", "super_admin", "creator"])
    await getOwnerContext()
    const { gameId, blobId } = await params

    const blob = await getBlobById(gameId, blobId)
    if (!blob) {
      return NextResponse.json({ error: "Blob not found", code: "NOT_FOUND" }, { status: 404 })
    }

    return NextResponse.json(blob)
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
    const { gameId, blobId } = await params
    await captureApiError(error, `/api/storage/${gameId}/blobs/${blobId}`, "GET")
    return NextResponse.json({ error: "Failed to fetch blob", code: "FETCH_FAILED" }, { status: 500 })
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ gameId: string; blobId: string }> }
) {
  try {
    await requirePlatformRole(["developer", "maintainer", "administrator", "super_admin", "creator"])
    await getOwnerContext()
    const { gameId, blobId } = await params

    await deleteBlob(gameId, blobId)
    return NextResponse.json({ success: true })
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
    const { gameId, blobId } = await params
    await captureApiError(error, `/api/storage/${gameId}/blobs/${blobId}`, "DELETE")
    return NextResponse.json({ error: "Failed to delete blob", code: "DELETE_FAILED" }, { status: 500 })
  }
}
