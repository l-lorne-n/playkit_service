import { drizzle } from "drizzle-orm/postgres-js"
import postgres from "postgres"
import * as schema from "./schema/schema"
import * as relations from "./schema/relations"

// Lazy-initialized connection to avoid build-time crashes when DATABASE_URL is not set
let _db: ReturnType<typeof drizzle> | null = null

function getDb() {
  if (!_db) {
    const client = postgres(process.env.DATABASE_URL!, {
      max: 1, // Single connection for serverless
      idle_timeout: 20,
      connect_timeout: 10,
      ssl: "require",
    })
    _db = drizzle(client, {
      schema: { ...schema, ...relations },
    })
  }
  return _db
}

export const db = new Proxy({} as ReturnType<typeof drizzle>, {
  get(_target, prop) {
    return (getDb() as any)[prop]
  },
})

// Re-export schema and relations for convenience
export { schema, relations }
