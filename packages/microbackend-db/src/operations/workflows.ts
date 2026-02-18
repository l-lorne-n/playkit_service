import { eq, and, isNull, desc } from "drizzle-orm"
import { mbDb } from "../drizzle"
import { workflow_definitions } from "../schema/schema"

export async function getWorkflowsByGame(gameId: string, ownerId: string) {
  return mbDb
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
}

export async function getWorkflowById(workflowId: string, ownerId: string) {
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

export async function createWorkflow(data: {
  game_id: string
  owner_id: string
  name: string
  slug: string
  description?: string | null
  definition_json: unknown
  http_method?: string
  auth_mode?: string
}) {
  const [workflow] = await mbDb.insert(workflow_definitions).values({
    game_id: data.game_id,
    owner_id: data.owner_id,
    name: data.name,
    slug: data.slug,
    description: data.description ?? null,
    definition_json: data.definition_json,
    http_method: data.http_method ?? 'POST',
    auth_mode: data.auth_mode ?? 'bearer',
  }).returning()
  return workflow
}

export async function updateWorkflow(workflowId: string, data: Record<string, unknown>) {
  const [updated] = await mbDb
    .update(workflow_definitions)
    .set({ ...data, updated_at: new Date().toISOString() })
    .where(eq(workflow_definitions.id, workflowId))
    .returning()
  return updated
}

export async function softDeleteWorkflow(workflowId: string) {
  await mbDb
    .update(workflow_definitions)
    .set({ deleted_at: new Date().toISOString() })
    .where(eq(workflow_definitions.id, workflowId))
}

export async function getPublishedWorkflow(gameId: string, slug: string) {
  const results = await mbDb
    .select()
    .from(workflow_definitions)
    .where(
      and(
        eq(workflow_definitions.game_id, gameId),
        eq(workflow_definitions.slug, slug),
        eq(workflow_definitions.status, 'published')
      )
    )
    .limit(1)
  return results[0] ?? null
}

export async function getActiveGameWorkflows() {
  return mbDb
    .selectDistinct({
      game_id: workflow_definitions.game_id,
      owner_id: workflow_definitions.owner_id,
    })
    .from(workflow_definitions)
    .where(isNull(workflow_definitions.deleted_at))
}
