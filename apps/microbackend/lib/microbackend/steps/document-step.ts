import {
  createDocument,
  queryDocuments,
  countDocuments,
  updateDocument,
  upsertDocument,
  deleteDocument,
} from "../storage/document-store"
import { checkDocumentQuota, invalidateDocumentQuotaCache } from "../storage/quota"

export async function executeDocumentQuery(
  gameId: string,
  config: {
    collection: string
    userId?: string
    filter?: Record<string, unknown>
    mode?: 'query' | 'count_only'
    limit?: number
    offset?: number
    sortBy?: 'newest' | 'oldest' | 'last_updated'
  }
): Promise<Record<string, unknown>> {
  if (config.mode === 'count_only') {
    const total = await countDocuments(gameId, config.collection, {
      userId: config.userId,
      filter: config.filter,
    })
    return { documents: [], count: total, hasMore: false }
  }

  const result = await queryDocuments(gameId, config.collection, {
    userId: config.userId,
    filter: config.filter,
    limit: config.limit,
    offset: config.offset,
    sortBy: config.sortBy,
  })

  return {
    documents: result.documents,
    count: result.count,
    hasMore: result.hasMore,
  }
}

export async function executeDocumentWrite(
  gameId: string,
  config: {
    operation: 'insert' | 'update' | 'upsert' | 'delete'
    collection: string
    docId?: string
    docKey?: string
    userId?: string
    data?: unknown
  }
): Promise<Record<string, unknown>> {
  switch (config.operation) {
    case 'insert': {
      const quota = await checkDocumentQuota(gameId, config.collection)
      if (!quota.allowed) {
        throw new Error(quota.reason)
      }
      const doc = await createDocument(gameId, config.collection, config.data, {
        userId: config.userId,
        docKey: config.docKey,
      })
      await invalidateDocumentQuotaCache(gameId, config.collection)
      return { id: doc.id, document: doc.document }
    }

    case 'update': {
      if (!config.docId) throw new Error('docId is required for update')
      const doc = await updateDocument(gameId, config.docId, config.data)
      return { id: doc.id, document: doc.document }
    }

    case 'upsert': {
      if (!config.docKey) throw new Error('docKey is required for upsert')
      const doc = await upsertDocument(
        gameId,
        config.collection,
        config.docKey,
        config.data,
        { userId: config.userId }
      )
      await invalidateDocumentQuotaCache(gameId, config.collection)
      return { id: doc.id, document: doc.document }
    }

    case 'delete': {
      if (!config.docId) throw new Error('docId is required for delete')
      await deleteDocument(gameId, config.docId)
      await invalidateDocumentQuotaCache(gameId, config.collection)
      return { id: config.docId, document: null }
    }

    default:
      throw new Error(`Unknown document operation: ${config.operation}`)
  }
}
