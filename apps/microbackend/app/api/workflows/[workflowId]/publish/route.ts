import { NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@/lib/utils/roles"
import { getOwnerContext } from "@/lib/utils/owner"
import { mbDb, workflow_definitions } from "@playkit/microbackend-db"
import { eq, and, isNull } from "@playkit/db/orm"
import { invalidateWorkflowCache } from "@/lib/microbackend/engine/workflow-loader"
import { captureApiError } from "@playkit/common/sentry"

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ workflowId: string }> }
) {
  try {
    await requirePlatformRole(["developer", "maintainer", "administrator", "super_admin", "creator"])
    const { ownerId } = await getOwnerContext()
    const { workflowId } = await params

    const results = await mbDb
      .select()
      .from(workflow_definitions)
      .where(
        and(
          eq(workflow_definitions.id, workflowId),
          eq(workflow_definitions.owner_id, ownerId),
          isNull(workflow_definitions.deleted_at)
        )
      )
      .limit(1)

    const workflow = results[0]
    if (!workflow) {
      return NextResponse.json({ error: "Workflow not found", code: "NOT_FOUND" }, { status: 404 })
    }

    const body = await request.json().catch(() => ({}))
    const action = body.action ?? 'publish' // 'publish' | 'unpublish'

    if (action === 'unpublish') {
      const [updated] = await mbDb
        .update(workflow_definitions)
        .set({
          status: 'draft',
          updated_at: new Date().toISOString(),
        })
        .where(eq(workflow_definitions.id, workflowId))
        .returning()

      await invalidateWorkflowCache(workflow.game_id, workflow.slug)
      return NextResponse.json(updated)
    }

    // Publish: increment version
    const [updated] = await mbDb
      .update(workflow_definitions)
      .set({
        status: 'published',
        version: workflow.version + 1,
        published_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .where(eq(workflow_definitions.id, workflowId))
      .returning()

    await invalidateWorkflowCache(workflow.game_id, workflow.slug)
    return NextResponse.json(updated)
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
    await captureApiError(error, `/api/workflows/${(await params).workflowId}/publish`, "POST")
    return NextResponse.json({ error: "Failed to publish workflow", code: "PUBLISH_FAILED" }, { status: 500 })
  }
}
