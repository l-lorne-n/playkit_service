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
 * Uses Redis cache with 5-minute TTL.
 */
export async function loadWorkflow(
  gameId: string,
  slug: string
): Promise<LoadedWorkflow | null> {
  const redis = getRedis()
  const key = cacheKey(gameId, slug)

  // Try cache first
  const cached = await redis.get(key)
  if (cached) {
    return JSON.parse(cached) as LoadedWorkflow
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

  // Cache the result
  await redis.set(key, JSON.stringify(loaded), 'EX', CACHE_TTL)

  return loaded
}

/**
 * Invalidate cached workflow when published/unpublished.
 */
export async function invalidateWorkflowCache(
  gameId: string,
  slug: string
): Promise<void> {
  const redis = getRedis()
  await redis.del(cacheKey(gameId, slug))
}
