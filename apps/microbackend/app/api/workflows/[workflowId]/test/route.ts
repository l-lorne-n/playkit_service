import { NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@/lib/utils/roles"
import { getOwnerContext } from "@/lib/utils/owner"
import { mbDb, workflow_definitions, workflow_executions } from "@playkit/microbackend-db"
import { eq, and, isNull } from "@playkit/db/orm"
import { executeWorkflow } from "@/lib/microbackend/engine/workflow-executor"
import type { WorkflowDefinition, VariablePool, StepTrace } from "@/lib/microbackend/types"
import { captureApiError } from "@playkit/common/sentry"

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ workflowId: string }> }
) {
  try {
    await requirePlatformRole(["developer", "maintainer", "administrator", "super_admin", "creator"])
    const { ownerId, userId } = await getOwnerContext()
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

    const body = await request.json()
    const testInputs = body.inputs ?? {}

    // Assemble test variable pool
    const pool: VariablePool = {
      start: {
        ...testInputs,
        sys: {
          userId: userId ?? 'test-user',
          gameId: workflow.game_id,
          timestamp: Date.now(),
          tokenType: 'developer',
        },
      },
    }

    // Create execution record for the test
    const [execRecord] = await mbDb.insert(workflow_executions).values({
      workflow_id: workflow.id,
      game_id: workflow.game_id,
      caller_user_id: userId ?? null,
      status: 'running',
      input: testInputs,
    }).returning({ id: workflow_executions.id })

    const definition = workflow.definition_json as unknown as WorkflowDefinition

    const trace: StepTrace[] = []
    const result = await executeWorkflow(definition, {
      gameId: workflow.game_id,
      ownerId,
      workflowId: workflow.id,
      executionId: execRecord.id,
      pool,
      trace,
    })

    // Update execution record
    await mbDb.update(workflow_executions)
      .set({
        status: result.success ? 'completed' : 'failed',
        output: result.data as Record<string, unknown> ?? null,
        error_message: result.error ?? null,
        duration_ms: result.durationMs,
        steps_executed: result.stepsExecuted,
        completed_at: new Date().toISOString(),
      })
      .where(eq(workflow_executions.id, execRecord.id))

    return NextResponse.json({
      success: result.success,
      data: result.data,
      error: result.error,
      stepsExecuted: result.stepsExecuted,
      durationMs: result.durationMs,
      executionId: execRecord.id,
      trace,
    })
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
    await captureApiError(error, `/api/workflows/${(await params).workflowId}/test`, "POST")
    return NextResponse.json({ error: "Failed to test workflow", code: "TEST_FAILED" }, { status: 500 })
  }
}
