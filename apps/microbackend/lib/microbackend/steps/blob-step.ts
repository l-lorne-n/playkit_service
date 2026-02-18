import {
  uploadBlob,
  listBlobs,
  getBlobById,
  deleteBlob,
} from "../storage/blob-store"
import { checkBlobQuota, invalidateBlobQuotaCache } from "../storage/quota"

export async function executeBlobUpload(
  gameId: string,
  config: {
    file: Buffer | ArrayBuffer | Blob
    pathName: string
    contentType?: string
    userId?: string
    maxSizeBytes?: number
  }
): Promise<Record<string, unknown>> {
  const fileSize = config.file instanceof Buffer
    ? config.file.length
    : config.file instanceof ArrayBuffer
      ? config.file.byteLength
      : config.file instanceof Blob
        ? config.file.size
        : 0

  if (config.maxSizeBytes && fileSize > config.maxSizeBytes) {
    throw new Error(`File size ${fileSize} exceeds limit ${config.maxSizeBytes}`)
  }

  const quota = await checkBlobQuota(gameId, fileSize)
  if (!quota.allowed) {
    throw new Error(quota.reason)
  }

  const blob = await uploadBlob(gameId, config.pathName, config.file, {
    contentType: config.contentType,
    userId: config.userId,
  })

  await invalidateBlobQuotaCache(gameId)

  return {
    url: blob.blob_url,
    path: blob.path_name,
    size: blob.size_bytes,
    id: blob.id,
  }
}

export async function executeBlobRead(
  gameId: string,
  config: {
    mode: 'list' | 'get'
    prefix?: string
    blobId?: string
    userId?: string
    limit?: number
  }
): Promise<Record<string, unknown>> {
  if (config.mode === 'get') {
    if (!config.blobId) throw new Error('blobId is required for get mode')
    const blob = await getBlobById(gameId, config.blobId)
    if (!blob) throw new Error(`Blob ${config.blobId} not found`)
    return {
      url: blob.blob_url,
      metadata: {
        id: blob.id,
        pathName: blob.path_name,
        contentType: blob.content_type,
        size: blob.size_bytes,
      },
      blobs: [],
      count: 1,
    }
  }

  const result = await listBlobs(gameId, {
    prefix: config.prefix,
    userId: config.userId,
    limit: config.limit,
  })

  return {
    blobs: result.blobs.map(b => ({
      id: b.id,
      url: b.blob_url,
      pathName: b.path_name,
      contentType: b.content_type,
      size: b.size_bytes,
    })),
    count: result.count,
    url: '',
    metadata: null,
  }
}

export async function executeBlobDelete(
  gameId: string,
  blobId: string
): Promise<void> {
  await deleteBlob(gameId, blobId)
  await invalidateBlobQuotaCache(gameId)
}
