import { put, list, del, head } from "@vercel/blob"
import { eq, and, sql, isNull, count as drizzleCount, sum } from "@playkit/db/orm"
import { mbDb, developer_blob_metadata } from "@playkit/microbackend-db"
import * as Sentry from "@sentry/nextjs"

export interface BlobMetadata {
  id: string
  game_id: string
  user_id: string | null
  blob_url: string
  path_name: string
  content_type: string | null
  size_bytes: number | null
  metadata: unknown
  created_at: string | null
}

const MAX_FILE_SIZE = 50 * 1024 * 1024 // 50MB
const MAX_GAME_STORAGE = 1024 * 1024 * 1024 // 1GB

export async function uploadBlob(
  gameId: string,
  pathName: string,
  data: Buffer | ReadableStream | Blob | ArrayBuffer,
  options?: { contentType?: string; userId?: string; metadata?: unknown }
): Promise<BlobMetadata> {
  const fullPath = `games/${gameId}/${pathName}`

  const blob = await put(fullPath, data, {
    access: 'public',
    contentType: options?.contentType,
  })

  // PutBlobResult doesn't include size — fetch it via head()
  const blobHead = await head(blob.url)
  const sizeBytes = blobHead.size

  const result = await mbDb
    .insert(developer_blob_metadata)
    .values({
      game_id: gameId,
      user_id: options?.userId ?? null,
      blob_url: blob.url,
      path_name: pathName,
      content_type: blob.contentType ?? options?.contentType ?? null,
      size_bytes: sizeBytes,
      metadata: options?.metadata ?? null,
    })
    .returning()

  return result[0] as BlobMetadata
}

export async function getBlobById(
  gameId: string,
  blobId: string
): Promise<BlobMetadata | null> {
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

  return (result[0] as BlobMetadata) ?? null
}

export async function listBlobs(
  gameId: string,
  options?: { prefix?: string; userId?: string; limit?: number; offset?: number }
): Promise<{ blobs: BlobMetadata[]; count: number }> {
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
    blobs: blobs as BlobMetadata[],
    count: Number(countResult[0]?.value ?? 0),
  }
}

export async function deleteBlob(
  gameId: string,
  blobId: string
): Promise<void> {
  const blob = await getBlobById(gameId, blobId)
  if (!blob) return

  // Delete from Vercel Blob storage
  try {
    await del(blob.blob_url)
  } catch (error) {
    Sentry.captureException(error)
  }

  // Soft-delete metadata record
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

export async function getUsage(
  gameId: string
): Promise<{ totalBytes: number; fileCount: number }> {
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
