/**
 * Document Store — MongoDB 实现
 *
 * 多租户文档存储，按 game_id 隔离。
 * 使用单个 MongoDB collection "developer_storage" 存储所有游戏的文档，
 * 通过 game_id + collection 字段做逻辑分组。
 *
 * 所有写入操作前会校验文档大小（256KB 上限），
 * 超大二进制数据应使用 Blob Storage。
 */

import { getMongoDb } from "../../db/mongodb"
import { ObjectId } from "mongodb"
import type { Collection, Filter, Sort } from "mongodb"
import * as Sentry from "@sentry/nextjs"
import { sanitizeFilter } from "./filter-sanitizer"

// ---- Constants ----

const COLLECTION_NAME = "developer_storage"

/** Maximum serialized size of a single document (256 KB) */
const MAX_DOCUMENT_SIZE_BYTES = 256 * 1024
/** Maximum number of top-level keys in a document */
const MAX_DOCUMENT_KEYS = 200

// ---- Types ----

export interface StorageDocument {
  id: string
  game_id: string
  collection: string
  doc_key: string | null
  user_id: string | null
  document: unknown
  metadata: unknown
  created_at: string | null
  updated_at: string | null
}

export interface QueryOptions {
  userId?: string
  filter?: Record<string, unknown>
  limit?: number
  offset?: number
  sortBy?: 'newest' | 'oldest' | 'last_updated'
}

/** MongoDB document shape (internal) */
interface MongoStorageDoc {
  _id: ObjectId
  game_id: string
  collection: string
  doc_key: string | null
  user_id: string | null
  document: unknown
  metadata: unknown
  created_at: Date
  updated_at: Date
  deleted_at: Date | null
}

// ---- Index initialization ----

let indexesEnsured = false

async function ensureIndexes(col: Collection<MongoStorageDoc>): Promise<void> {
  if (indexesEnsured) return
  try {
    await Promise.all([
      col.createIndex({ game_id: 1, collection: 1 }),
      col.createIndex({ game_id: 1, user_id: 1 }),
      col.createIndex(
        { game_id: 1, collection: 1, doc_key: 1 },
        { unique: true, partialFilterExpression: { doc_key: { $type: "string" } } }
      ),
      col.createIndex({ created_at: -1 }),
    ])
    indexesEnsured = true
  } catch (error) {
    // Indexes may already exist — that's fine
    Sentry.captureException(error, {
      tags: { module: 'document-store', action: 'ensureIndexes' },
    })
  }
}

async function getCollection(): Promise<Collection<MongoStorageDoc>> {
  const db = await getMongoDb()
  const col = db.collection<MongoStorageDoc>(COLLECTION_NAME)
  await ensureIndexes(col)
  return col
}

// ---- Validation ----

function validateDocumentSize(document: unknown): void {
  const serialized = JSON.stringify(document)
  const byteLength = new TextEncoder().encode(serialized).length

  if (byteLength > MAX_DOCUMENT_SIZE_BYTES) {
    throw new Error(
      `Document too large: ${(byteLength / 1024).toFixed(1)} KB exceeds maximum ${MAX_DOCUMENT_SIZE_BYTES / 1024} KB. ` +
      `Use Blob storage for binary/large data.`
    )
  }

  if (typeof document === 'object' && document !== null && !Array.isArray(document)) {
    const keyCount = Object.keys(document).length
    if (keyCount > MAX_DOCUMENT_KEYS) {
      throw new Error(
        `Document has too many keys: ${keyCount} exceeds maximum ${MAX_DOCUMENT_KEYS}.`
      )
    }
  }
}

// ---- Helpers ----

function toStorageDocument(doc: MongoStorageDoc): StorageDocument {
  return {
    id: doc._id.toHexString(),
    game_id: doc.game_id,
    collection: doc.collection,
    doc_key: doc.doc_key,
    user_id: doc.user_id,
    document: doc.document,
    metadata: doc.metadata,
    created_at: doc.created_at?.toISOString() ?? null,
    updated_at: doc.updated_at?.toISOString() ?? null,
  }
}

function notDeleted(): Filter<MongoStorageDoc> {
  return { deleted_at: null }
}

function toObjectId(id: string): ObjectId {
  return ObjectId.createFromHexString(id)
}

// ---- Public API ----

export async function createDocument(
  gameId: string,
  collection: string,
  document: unknown,
  options?: { userId?: string; docKey?: string; metadata?: unknown }
): Promise<StorageDocument> {
  validateDocumentSize(document)

  const col = await getCollection()
  const now = new Date()
  const _id = new ObjectId()

  const doc: MongoStorageDoc = {
    _id,
    game_id: gameId,
    collection,
    doc_key: options?.docKey ?? null,
    user_id: options?.userId ?? null,
    document,
    metadata: options?.metadata ?? null,
    created_at: now,
    updated_at: now,
    deleted_at: null,
  }

  await col.insertOne(doc)
  return toStorageDocument(doc)
}

export async function findDocumentById(
  gameId: string,
  docId: string
): Promise<StorageDocument | null> {
  const col = await getCollection()
  const doc = await col.findOne({
    _id: toObjectId(docId),
    game_id: gameId,
    ...notDeleted(),
  })

  return doc ? toStorageDocument(doc) : null
}

export async function findDocumentByKey(
  gameId: string,
  collection: string,
  docKey: string
): Promise<StorageDocument | null> {
  const col = await getCollection()
  const doc = await col.findOne({
    game_id: gameId,
    collection,
    doc_key: docKey,
    ...notDeleted(),
  })

  return doc ? toStorageDocument(doc) : null
}

export async function queryDocuments(
  gameId: string,
  collection: string,
  options?: QueryOptions
): Promise<{ documents: StorageDocument[]; count: number; hasMore: boolean }> {
  const limit = Math.min(options?.limit ?? 50, 200)
  const offset = options?.offset ?? 0

  const col = await getCollection()

  // Build filter
  const filter: Filter<MongoStorageDoc> = {
    game_id: gameId,
    collection,
    ...notDeleted(),
  }

  if (options?.userId) {
    filter.user_id = options.userId
  }

  // JSONB containment (@>) → MongoDB dot-notation match
  // { status: "active", level: 5 } → { "document.status": "active", "document.level": 5 }
  if (options?.filter && Object.keys(options.filter).length > 0) {
    const safeFilter = sanitizeFilter(options.filter)
    for (const [key, value] of Object.entries(safeFilter)) {
      (filter as any)[`document.${key}`] = value
    }
  }

  const sort: Sort = options?.sortBy === 'oldest'
    ? { created_at: 1 }
    : options?.sortBy === 'last_updated'
      ? { updated_at: -1 }
      : { created_at: -1 }

  const [documents, total] = await Promise.all([
    col.find(filter).sort(sort).skip(offset).limit(limit).toArray(),
    col.countDocuments(filter),
  ])

  return {
    documents: documents.map(toStorageDocument),
    count: total,
    hasMore: offset + limit < total,
  }
}

export async function countDocuments(
  gameId: string,
  collection: string,
  options?: { userId?: string; filter?: Record<string, unknown> }
): Promise<number> {
  const col = await getCollection()

  const filter: Filter<MongoStorageDoc> = {
    game_id: gameId,
    collection,
    ...notDeleted(),
  }

  if (options?.userId) {
    filter.user_id = options.userId
  }

  if (options?.filter && Object.keys(options.filter).length > 0) {
    const safeFilter = sanitizeFilter(options.filter)
    for (const [key, value] of Object.entries(safeFilter)) {
      (filter as any)[`document.${key}`] = value
    }
  }

  return col.countDocuments(filter)
}

/**
 * Count all documents for a game (across all collections).
 * Used by cron jobs and usage dashboards.
 */
export async function countAllDocuments(gameId: string): Promise<number> {
  const col = await getCollection()
  return col.countDocuments({
    game_id: gameId,
    ...notDeleted(),
  })
}

export async function updateDocument(
  gameId: string,
  docId: string,
  document: unknown,
  options?: { metadata?: unknown }
): Promise<StorageDocument> {
  validateDocumentSize(document)

  const col = await getCollection()
  const now = new Date()

  const result = await col.findOneAndUpdate(
    {
      _id: toObjectId(docId),
      game_id: gameId,
      ...notDeleted(),
    },
    {
      $set: {
        document,
        ...(options?.metadata !== undefined ? { metadata: options.metadata } : {}),
        updated_at: now,
      },
    },
    { returnDocument: 'after' }
  )

  if (!result) {
    throw new Error(`Document ${docId} not found in game ${gameId}`)
  }

  return toStorageDocument(result)
}

export async function upsertDocument(
  gameId: string,
  collection: string,
  docKey: string,
  document: unknown,
  options?: { userId?: string; metadata?: unknown }
): Promise<StorageDocument> {
  validateDocumentSize(document)

  const col = await getCollection()
  const now = new Date()

  const result = await col.findOneAndUpdate(
    {
      game_id: gameId,
      collection,
      doc_key: docKey,
      ...notDeleted(),
    },
    {
      $set: {
        document,
        ...(options?.metadata !== undefined ? { metadata: options.metadata } : {}),
        updated_at: now,
      },
      $setOnInsert: {
        game_id: gameId,
        collection,
        doc_key: docKey,
        user_id: options?.userId ?? null,
        created_at: now,
        deleted_at: null,
      },
    },
    { upsert: true, returnDocument: 'after' }
  )

  if (!result) {
    throw new Error(`Upsert failed for doc_key ${docKey} in ${collection}`)
  }

  return toStorageDocument(result)
}

export async function deleteDocument(
  gameId: string,
  docId: string
): Promise<void> {
  const col = await getCollection()
  await col.updateOne(
    {
      _id: toObjectId(docId),
      game_id: gameId,
      ...notDeleted(),
    },
    { $set: { deleted_at: new Date() } }
  )
}
