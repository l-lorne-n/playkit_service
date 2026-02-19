import { getPublishedWorkflow } from "@playkit/microbackend-db"
import { getRedis } from "@playkit/common/redis"
import type { WorkflowDefinition } from "../types"

const CACHE_TTL = 300 // 5 minutes

interface LoadedWorkflow {
  id: string
  gameId: string
  ownerId: string
  name: string
  slug: string
  definitionJson: WorkflowDefinition
  httpMethod: string
  authMode: string
  rateLimitRpm: number
}

function cacheKey(gameId: string, slug: string): string {
  return `mb:wf:${gameId}:${slug}`
}

/**
 * Load a published workflow definition by gameId + slug.
 * Uses Redis cache with 5-minute TTL. Falls back to DB if Redis is unavailable.
 */
export async function loadWorkflow(
  gameId: string,
  slug: string
): Promise<LoadedWorkflow | null> {
  const key = cacheKey(gameId, slug)

  // Try cache first
  try {
    const redis = getRedis()
    const cached = await redis.get(key)
    if (cached) {
      return JSON.parse(cached) as LoadedWorkflow
    }
  } catch (error) {
    console.error("[WORKFLOW_LOADER] Redis cache read failed, falling back to DB:", error)
  }

  // Query DB
  const row = await getPublishedWorkflow(gameId, slug)
  if (!row) return null

  const loaded: LoadedWorkflow = {
    id: row.id,
    gameId: row.game_id,
    ownerId: row.owner_id,
    name: row.name,
    slug: row.slug,
    definitionJson: row.definition_json as unknown as WorkflowDefinition,
    httpMethod: row.http_method ?? 'POST',
    authMode: row.auth_mode ?? 'bearer',
    rateLimitRpm: row.rate_limit_rpm ?? 60,
  }

  // Cache the result (best-effort)
  try {
    const redis = getRedis()
    await redis.set(key, JSON.stringify(loaded), 'EX', CACHE_TTL)
  } catch (error) {
    console.error("[WORKFLOW_LOADER] Redis cache write failed:", error)
  }

  return loaded
}

/**
 * Invalidate cached workflow when published/unpublished.
 * Best-effort: silently skips if Redis is unavailable.
 */
export async function invalidateWorkflowCache(
  gameId: string,
  slug: string
): Promise<void> {
  try {
    const redis = getRedis()
    await redis.del(cacheKey(gameId, slug))
  } catch (error) {
    console.error("[WORKFLOW_LOADER] Redis cache invalidation failed:", error)
  }
}
