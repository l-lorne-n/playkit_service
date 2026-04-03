import { drizzle } from "drizzle-orm/postgres-js"
import postgres from "postgres"
import * as schema from "./schema/schema"

// Serverless optimized connection settings — separate microbackend database
// postgres() is lazy — it only connects on first query, so missing URL
// will throw a clear error at runtime, not at module load / build time.
const client = postgres(process.env.MICROBACKEND_DATABASE_URL!, {
  max: 1, // Single connection for serverless
  idle_timeout: 20,
  connect_timeout: 10,
  ssl: "require",
})

export const mbDb = drizzle(client, { schema })

// Re-export schema for convenience
export { schema }
