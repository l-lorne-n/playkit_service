import { Pool } from "@neondatabase/serverless"
import { drizzle } from "drizzle-orm/neon-serverless"
import * as schema from "./schema/schema"
import * as relations from "./schema/relations"

// Neon serverless driver — uses WebSocket for connection pooling and transaction support.
// Unlike postgres.js (TCP), this doesn't crash at build time because Pool() is lazy:
// it only connects when a query is actually executed.
const pool = new Pool({ connectionString: process.env.DATABASE_URL })

export const db = drizzle({ client: pool, schema: { ...schema, ...relations } })

// Warm DB connection during module INIT (overlaps with Vercel cold start)
// Moves Neon WebSocket connection latency off the critical request path
const _warmup = pool.query("SELECT 1").catch(() => {})

// Re-export schema and relations for convenience
export { schema, relations }
