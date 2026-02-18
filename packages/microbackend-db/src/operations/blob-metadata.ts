import { eq, and, sql, isNull, count as drizzleCount, sum } from "drizzle-orm"
import { mbDb } from "../drizzle"
import { developer_blob_metadata } from "../schema/schema"

export async function insertBlobMetadata(data: {
  game_id: string
  user_id?: string | null
  blob_url: string
  path_name: string
  content_type?: string | null
  size_bytes?: number | null
  metadata?: unknown
}) {
  const result = await mbDb
    .insert(developer_blob_metadata)
    .values({
      game_id: data.game_id,
      user_id: data.user_id ?? null,
      blob_url: data.blob_url,
      path_name: data.path_name,
      content_type: data.content_type ?? null,
      size_bytes: data.size_bytes ?? null,
      metadata: data.metadata ?? null,
    })
    .returning()
  return result[0]
}

export async function getBlobById(gameId: string, blobId: string) {
  const result = await mbDb
    .select()
    .from(developer_blob_metadata)
    .where(
      and(
        eq(developer_blob_metadata.game_id, gameId),
        eq(developer_blob_metadata.id, blobId),
        isNull(developer_blob_metadata.deleted_at)
      )
    )
    .limit(1)
  return result[0] ?? null
}

export async function listBlobs(
  gameId: string,
  options?: { prefix?: string; userId?: string; limit?: number; offset?: number }
) {
  const limit = Math.min(options?.limit ?? 50, 200)
  const offset = options?.offset ?? 0

  const conditions = [
    eq(developer_blob_metadata.game_id, gameId),
    isNull(developer_blob_metadata.deleted_at),
  ]

  if (options?.userId) {
    conditions.push(eq(developer_blob_metadata.user_id, options.userId))
  }

  if (options?.prefix) {
    conditions.push(
      sql`${developer_blob_metadata.path_name} LIKE ${options.prefix + '%'}`
    )
  }

  const [blobs, countResult] = await Promise.all([
    mbDb
      .select()
      .from(developer_blob_metadata)
      .where(and(...conditions))
      .limit(limit)
      .offset(offset),
    mbDb
      .select({ value: drizzleCount() })
      .from(developer_blob_metadata)
      .where(and(...conditions)),
  ])

  return {
    blobs,
    count: Number(countResult[0]?.value ?? 0),
  }
}

export async function softDeleteBlob(gameId: string, blobId: string) {
  await mbDb
    .update(developer_blob_metadata)
    .set({ deleted_at: sql`CURRENT_TIMESTAMP` })
    .where(
      and(
        eq(developer_blob_metadata.game_id, gameId),
        eq(developer_blob_metadata.id, blobId)
      )
    )
}

export async function getBlobUsage(gameId: string) {
  const result = await mbDb
    .select({
      totalBytes: sum(developer_blob_metadata.size_bytes),
      fileCount: drizzleCount(),
    })
    .from(developer_blob_metadata)
    .where(
      and(
        eq(developer_blob_metadata.game_id, gameId),
        isNull(developer_blob_metadata.deleted_at)
      )
    )

  return {
    totalBytes: Number(result[0]?.totalBytes ?? 0),
    fileCount: Number(result[0]?.fileCount ?? 0),
  }
}
