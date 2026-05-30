import { NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@/lib/utils/roles"
import { getOwnerContext } from "@/lib/utils/owner"
import { queryDocuments, createDocument } from "@/lib/microbackend/storage/document-store"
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
    const collection = searchParams.get('collection') ?? ''
    const userId = searchParams.get('userId') ?? undefined
    const limit = Number(searchParams.get('limit') ?? 50)
    const offset = Number(searchParams.get('offset') ?? 0)
    const sortBy = (searchParams.get('sortBy') as 'newest' | 'oldest' | 'last_updated') ?? 'newest'

    if (!collection) {
      return NextResponse.json({ error: "collection is required", code: "MISSING_COLLECTION" }, { status: 400 })
    }

    const result = await queryDocuments(gameId, collection, {
      userId,
      limit,
      offset,
      sortBy,
    })

    return NextResponse.json(result)
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
    await captureApiError(error, `/api/storage/${(await params).gameId}/documents`, "GET")
    return NextResponse.json({ error: "Failed to fetch documents", code: "FETCH_FAILED" }, { status: 500 })
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ gameId: string }> }
) {
  try {
    await requirePlatformRole(["developer", "maintainer", "administrator", "super_admin", "creator"])
    await getOwnerContext()
    const { gameId } = await params

    const body = await request.json()
    const { collection, document: docData, userId, docKey } = body

    if (!collection || !docData) {
      return NextResponse.json(
        { error: "collection and document are required", code: "MISSING_FIELDS" },
        { status: 400 }
      )
    }

    const doc = await createDocument(gameId, collection, docData, { userId, docKey })
    return NextResponse.json(doc, { status: 201 })
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
    await captureApiError(error, `/api/storage/${(await params).gameId}/documents`, "POST")
    return NextResponse.json({ error: "Failed to create document", code: "CREATE_FAILED" }, { status: 500 })
  }
}
