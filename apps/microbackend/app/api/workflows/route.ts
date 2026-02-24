import { NextRequest, NextResponse } from "next/server"
import { requireRole } from "@/lib/utils/roles"
import { getOwnerContext } from "@/lib/utils/owner"
import { mbDb, workflow_definitions } from "@playkit/microbackend-db"
import { eq, and, isNull, desc } from "drizzle-orm"
import { captureApiError } from "@playkit/common/sentry"

export async function GET(request: NextRequest) {
  try {
    console.log("[workflows] requireRole...")
    await requireRole(["developer", "maintainer", "administrator", "super_admin", "creator"])
    console.log("[workflows] getOwnerContext...")
    const { ownerId } = await getOwnerContext()
    console.log("[workflows] ownerId:", ownerId)

    const gameId = request.nextUrl.searchParams.get('gameId')
    if (!gameId) {
      return NextResponse.json({ error: "gameId is required", code: "MISSING_GAME_ID" }, { status: 400 })
    }

    console.log("[workflows] querying DB for gameId:", gameId)
    const workflows = await mbDb
      .select()
      .from(workflow_definitions)
      .where(
        and(
          eq(workflow_definitions.game_id, gameId),
          eq(workflow_definitions.owner_id, ownerId),
          isNull(workflow_definitions.deleted_at)
        )
      )
      .orderBy(desc(workflow_definitions.created_at))

    return NextResponse.json(workflows)
  } catch (error) {
    console.error("[workflows] GET error:", error)
    if (error instanceof Error) {
      if (error.message === "Unauthorized") return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
      if (error.message === "Insufficient permissions") return NextResponse.json({ error: "Insufficient permissions" }, { status: 403 })
    }
    await captureApiError(error, "/api/workflows", "GET")
    return NextResponse.json({ error: "Failed to fetch workflows", code: "FETCH_FAILED" }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    await requireRole(["developer", "maintainer", "administrator", "super_admin", "creator"])
    const { ownerId } = await getOwnerContext()

    const body = await request.json()
    const { gameId, name, slug, description, httpMethod, authMode } = body

    if (!gameId || !name || !slug) {
      return NextResponse.json(
        { error: "gameId, name, and slug are required", code: "MISSING_FIELDS" },
        { status: 400 }
      )
    }

    // Validate slug format (alphanumeric + hyphens)
    if (!/^[a-z0-9][a-z0-9-]*[a-z0-9]$|^[a-z0-9]$/.test(slug)) {
      return NextResponse.json(
        { error: "Slug must contain only lowercase letters, numbers, and hyphens", code: "INVALID_SLUG" },
        { status: 400 }
      )
    }

    // Default workflow definition with start + end nodes
    const defaultDefinition = {
      nodes: [
        {
          id: 'start',
          type: 'start' as const,
          data: { label: 'Start', config: { variables: [] } },
          position: { x: 250, y: 50 },
        },
        {
          id: 'end',
          type: 'end' as const,
          data: { label: 'End', config: { outputs: [], statusCode: 200 } },
          position: { x: 250, y: 400 },
        },
      ],
      edges: [],
    }

    const [workflow] = await mbDb.insert(workflow_definitions).values({
      game_id: gameId,
      owner_id: ownerId,
      name,
      slug,
      description: description ?? null,
      definition_json: defaultDefinition,
      http_method: httpMethod ?? 'POST',
      auth_mode: authMode ?? 'bearer',
    }).returning()

    return NextResponse.json(workflow, { status: 201 })
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "Unauthorized") return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
      if (error.message.includes("unique")) {
        return NextResponse.json({ error: "A workflow with this slug already exists for this game", code: "DUPLICATE_SLUG" }, { status: 409 })
      }
    }
    await captureApiError(error, "/api/workflows", "POST")
    return NextResponse.json({ error: "Failed to create workflow", code: "CREATE_FAILED" }, { status: 500 })
  }
}
