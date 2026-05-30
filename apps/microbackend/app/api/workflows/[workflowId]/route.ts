import { NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@/lib/utils/roles"
import { getOwnerContext } from "@/lib/utils/owner"
import { mbDb, workflow_definitions } from "@playkit/microbackend-db"
import { eq, and, isNull } from "@playkit/db/orm"
import { captureApiError } from "@playkit/common/sentry"
import { validateWorkflowDefinition } from "@/lib/microbackend/validation/workflow-schema"

async function getOwnedWorkflow(workflowId: string, ownerId: string) {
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
  return results[0] ?? null
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ workflowId: string }> }
) {
  try {
    await requirePlatformRole(["developer", "maintainer", "administrator", "super_admin", "creator"])
    const { ownerId } = await getOwnerContext()
    const { workflowId } = await params

    const workflow = await getOwnedWorkflow(workflowId, ownerId)
    if (!workflow) {
      return NextResponse.json({ error: "Workflow not found", code: "NOT_FOUND" }, { status: 404 })
    }

    return NextResponse.json(workflow)
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
    await captureApiError(error, `/api/workflows/${(await params).workflowId}`, "GET")
    return NextResponse.json({ error: "Failed to fetch workflow", code: "FETCH_FAILED" }, { status: 500 })
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ workflowId: string }> }
) {
  try {
    await requirePlatformRole(["developer", "maintainer", "administrator", "super_admin", "creator"])
    const { ownerId } = await getOwnerContext()
    const { workflowId } = await params

    const workflow = await getOwnedWorkflow(workflowId, ownerId)
    if (!workflow) {
      return NextResponse.json({ error: "Workflow not found", code: "NOT_FOUND" }, { status: 404 })
    }

    const body = await request.json()
    const { name, description, definitionJson, httpMethod, authMode, rateLimitRpm } = body

    // Validate workflow definition if provided
    if (definitionJson !== undefined) {
      const validation = validateWorkflowDefinition(definitionJson)
      if (!validation.valid) {
        return NextResponse.json(
          { error: "Invalid workflow definition", code: "VALIDATION_FAILED", details: validation.errors },
          { status: 400 }
        )
      }
    }

    const updateData: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    }
    if (name !== undefined) updateData.name = name
    if (description !== undefined) updateData.description = description
    if (definitionJson !== undefined) updateData.definition_json = definitionJson
    if (httpMethod !== undefined) updateData.http_method = httpMethod
    if (authMode !== undefined) updateData.auth_mode = authMode
    if (rateLimitRpm !== undefined) updateData.rate_limit_rpm = rateLimitRpm

    const [updated] = await mbDb
      .update(workflow_definitions)
      .set(updateData)
      .where(eq(workflow_definitions.id, workflowId))
      .returning()

    return NextResponse.json(updated)
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
    await captureApiError(error, `/api/workflows/${(await params).workflowId}`, "PUT")
    return NextResponse.json({ error: "Failed to update workflow", code: "UPDATE_FAILED" }, { status: 500 })
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ workflowId: string }> }
) {
  try {
    await requirePlatformRole(["developer", "maintainer", "administrator", "super_admin", "creator"])
    const { ownerId } = await getOwnerContext()
    const { workflowId } = await params

    const workflow = await getOwnedWorkflow(workflowId, ownerId)
    if (!workflow) {
      return NextResponse.json({ error: "Workflow not found", code: "NOT_FOUND" }, { status: 404 })
    }

    // Soft delete
    await mbDb
      .update(workflow_definitions)
      .set({ deleted_at: new Date().toISOString() })
      .where(eq(workflow_definitions.id, workflowId))

    return NextResponse.json({ success: true })
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
    await captureApiError(error, `/api/workflows/${(await params).workflowId}`, "DELETE")
    return NextResponse.json({ error: "Failed to delete workflow", code: "DELETE_FAILED" }, { status: 500 })
  }
}
