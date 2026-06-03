/**
 * MongoDB 连接单例（Serverless 优化）
 *
 * 遵循 Vercel 官方推荐的 Global Promise 缓存 pattern：
 * - 开发环境：用 global._mongoClientPromise 防止 HMR 泄漏连接
 * - 生产环境：模块作用域缓存，每个 serverless 实例一个连接
 *
 * 连接池参数针对 Vercel serverless 调优：
 * - maxPoolSize: 5（防止并发函数实例打爆 Atlas 连接限制）
 * - minPoolSize: 1（保持至少一个连接热备）
 */

import { MongoClient, type Db, type MongoClientOptions } from "mongodb"

const uri = process.env.MICROBACKEND_MONGODB_URI

// 允许在没有 MICROBACKEND_MONGODB_URI 时不崩溃（本地开发可能不需要 MongoDB）
// 但调用 getMongoDb() 时会抛错
const options: MongoClientOptions = {
  maxPoolSize: 5,
  minPoolSize: 1,
  serverSelectionTimeoutMS: 5000,
  socketTimeoutMS: 30000,
  maxIdleTimeMS: 30000,
  waitQueueTimeoutMS: 5000,
}

let clientPromise: Promise<MongoClient> | null = null

declare global {
  // eslint-disable-next-line no-var
  var _mongoClientPromise: Promise<MongoClient> | undefined
}

function getClientPromise(): Promise<MongoClient> {
  if (!uri) {
    throw new Error(
      "Missing environment variable: MICROBACKEND_MONGODB_URI. " +
      "Set it to your MongoDB Atlas connection string."
    )
  }

  if (process.env.NODE_ENV === "development") {
    // In development, use a global variable so HMR doesn't leak connections
    if (!global._mongoClientPromise) {
      const client = new MongoClient(uri, options)
      global._mongoClientPromise = client.connect()
    }
    return global._mongoClientPromise
  }

  // In production, module-scoped promise is fine (one per serverless instance)
  if (!clientPromise) {
    const client = new MongoClient(uri, options)
    clientPromise = client.connect()
  }
  return clientPromise
}

/**
 * Get the MongoDB database instance.
 * Reuses the cached connection promise — safe to call from any API route.
 */
export async function getMongoDb(): Promise<Db> {
  const client = await getClientPromise()
  return client.db(process.env.MONGODB_DB_NAME ?? "playkit")
}

/**
 * Get the raw MongoClient (for advanced operations like sessions/transactions).
 */
export async function getMongoClient(): Promise<MongoClient> {
  return getClientPromise()
}
