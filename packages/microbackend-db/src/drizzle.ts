import { neon } from "@neondatabase/serverless"
import { drizzle } from "drizzle-orm/neon-http"
import * as schema from "./schema/schema"

// Neon HTTP driver — each query is a single HTTPS request with zero connection overhead.
// No transactions needed in microbackend, so HTTP mode is optimal.
// neon() is lazy — it doesn't connect until a query is executed.
const sql = neon(process.env.MICROBACKEND_DATABASE_URL!)

export const mbDb = drizzle({ client: sql, schema })

// Re-export schema for convenience
export { schema }
