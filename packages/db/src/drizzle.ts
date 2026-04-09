import { Pool } from "pg"
import { drizzle } from "drizzle-orm/node-postgres"
import { attachDatabasePool } from "@vercel/functions"
import * as schema from "./schema/schema"
import * as relations from "./schema/relations"

// TCP connection pool — Vercel Fluid keeps the function warm so connections are reused.
// attachDatabasePool ensures idle connections are cleaned up before function suspension.
const pool = new Pool({ connectionString: process.env.DATABASE_URL })
attachDatabasePool(pool)

export const db = drizzle({ client: pool, schema: { ...schema, ...relations } })


// Re-export schema and relations for convenience
export { schema, relations }
