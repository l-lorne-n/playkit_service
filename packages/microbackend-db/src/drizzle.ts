import { Pool } from "pg"
import { drizzle } from "drizzle-orm/node-postgres"
import { attachDatabasePool } from "@vercel/functions"
import * as schema from "./schema/schema"

// TCP connection pool — Vercel Fluid keeps the function warm so connections are reused.
// attachDatabasePool ensures idle connections are cleaned up before function suspension.
const pool = new Pool({ connectionString: process.env.MICROBACKEND_DATABASE_URL })
attachDatabasePool(pool)

export const mbDb = drizzle({ client: pool, schema })

// Re-export schema for convenience
export { schema }
