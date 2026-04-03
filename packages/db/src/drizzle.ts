import { drizzle } from "drizzle-orm/postgres-js"
import postgres from "postgres"
import * as schema from "./schema/schema"
import * as relations from "./schema/relations"

// Serverless optimized connection settings
const client = postgres(process.env.DATABASE_URL!, {
  max: 1, // Single connection for serverless
  idle_timeout: 20,
  connect_timeout: 10,
  ssl: "require",
})

export const db = drizzle(client, {
  schema: { ...schema, ...relations },
})

// Re-export schema and relations for convenience
export { schema, relations }
