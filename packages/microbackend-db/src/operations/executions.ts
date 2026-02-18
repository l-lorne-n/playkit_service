import { eq, and, gte, count as countFn } from "drizzle-orm"
import { mbDb } from "../drizzle"
import { workflow_executions } from "../schema/schema"

export async function createExecution(data: {
  workflow_id: string
  game_id: string
  caller_user_id?: string | null
  caller_token_id?: string | null
  status?: string
  input?: unknown
}) {
  const [record] = await mbDb.insert(workflow_executions).values({
    workflow_id: data.workflow_id,
    game_id: data.game_id,
    caller_user_id: data.caller_user_id ?? null,
    caller_token_id: data.caller_token_id ?? null,
    status: data.status ?? 'running',
    input: data.input as Record<string, unknown> ?? null,
  }).returning({ id: workflow_executions.id })
  return record
}

export async function completeExecution(
  executionId: string,
  result: {
    success: boolean
    data?: Record<string, unknown> | null
    error?: string | null
    durationMs: number
    stepsExecuted: number
  }
) {
  await mbDb.update(workflow_executions)
    .set({
      status: result.success ? 'completed' : 'failed',
      output: result.data ?? null,
      error_message: result.error ?? null,
      duration_ms: result.durationMs,
      steps_executed: result.stepsExecuted,
      completed_at: new Date().toISOString(),
    })
    .where(eq(workflow_executions.id, executionId))
}

export async function countExecutions(gameId: string, since: Date) {
  const result = await mbDb
    .select({ count: countFn() })
    .from(workflow_executions)
    .where(
      and(
        eq(workflow_executions.game_id, gameId),
        gte(workflow_executions.created_at, since.toISOString())
      )
    )
  return Number(result[0]?.count ?? 0)
}
