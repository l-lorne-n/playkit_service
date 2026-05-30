import { NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@/lib/utils/roles"
import { getOwnerContext } from "@/lib/utils/owner"
import { findDocumentById, updateDocument, deleteDocument } from "@/lib/microbackend/storage/document-store"
import { captureApiError } from "@playkit/common/sentry"

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ gameId: string; docId: string }> }
) {
  try {
    await requirePlatformRole(["developer", "maintainer", "administrator", "super_admin", "creator"])
    await getOwnerContext()
    const { gameId, docId } = await params

    const doc = await findDocumentById(gameId, docId)
    if (!doc) {
      return NextResponse.json({ error: "Document not found", code: "NOT_FOUND" }, { status: 404 })
    }

    return NextResponse.json(doc)
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
    const { gameId, docId } = await params
    await captureApiError(error, `/api/storage/${gameId}/documents/${docId}`, "GET")
    return NextResponse.json({ error: "Failed to fetch document", code: "FETCH_FAILED" }, { status: 500 })
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ gameId: string; docId: string }> }
) {
  try {
    await requirePlatformRole(["developer", "maintainer", "administrator", "super_admin", "creator"])
    await getOwnerContext()
    const { gameId, docId } = await params

    const body = await request.json()
    const doc = await updateDocument(gameId, docId, body.document ?? body)

    return NextResponse.json(doc)
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
    const { gameId, docId } = await params
    await captureApiError(error, `/api/storage/${gameId}/documents/${docId}`, "PUT")
    return NextResponse.json({ error: "Failed to update document", code: "UPDATE_FAILED" }, { status: 500 })
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ gameId: string; docId: string }> }
) {
  try {
    await requirePlatformRole(["developer", "maintainer", "administrator", "super_admin", "creator"])
    await getOwnerContext()
    const { gameId, docId } = await params

    await deleteDocument(gameId, docId)
    return NextResponse.json({ success: true })
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
    const { gameId, docId } = await params
    await captureApiError(error, `/api/storage/${gameId}/documents/${docId}`, "DELETE")
    return NextResponse.json({ error: "Failed to delete document", code: "DELETE_FAILED" }, { status: 500 })
  }
}
