import { drizzle } from "drizzle-orm/postgres-js"
import postgres from "postgres"
import * as schema from "./schema/schema"

if (!process.env.MICROBACKEND_DATABASE_URL) {
  throw new Error("MICROBACKEND_DATABASE_URL is not set")
}

// Serverless optimized connection settings — separate microbackend database
const client = postgres(process.env.MICROBACKEND_DATABASE_URL, {
  max: 1, // Single connection for serverless
  idle_timeout: 20,
  connect_timeout: 10,
  ssl: "require",
})

export const mbDb = drizzle(client, { schema })

// Re-export schema for convenience
export { schema }
