import { Pool } from "pg"
import { drizzle } from "drizzle-orm/node-postgres"
import * as schema from "./schema/schema"
import * as relations from "./schema/relations"

// TCP connection pool — Vercel Fluid keeps the function warm so connections are reused.
// attachDatabasePool (below, guarded) ensures idle connections are cleaned up before
// function suspension when running on Fluid; it's a no-op elsewhere.
//
// Explicit timeouts are CRITICAL: without them pg.Pool will queue connection
// acquisition indefinitely if Postgres is at max_connections or the network stalls.
// That causes the serverless gateway to return 502 before our handlers can run their
// try/catch → no logs. Bounding these timeouts turns silent stalls into loud,
// loggable errors that our `withDbRetry` wrapper can retry.
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  // Fail a connection attempt after 5s instead of hanging until the gateway kills us.
  connectionTimeoutMillis: 5_000,
  // Release idle sockets after 30s so Neon doesn't drop them from under us.
  idleTimeoutMillis: 30_000,
  // Cap concurrent sockets per lambda instance; tune if needed.
  max: 10,
  // Keep TCP alive so intermediate NATs don't silently drop idle connections.
  keepAlive: true,
})

// Surface pool-level errors instead of letting them take down the process.
// Without this listener, an 'error' event on an idle client throws and can kill the lambda.
//
// Neon tears down idle TCP sockets server-side (compute auto-suspend, pooler
// idle eviction, infra reboots). Those surface here as ETIMEDOUT / ECONNRESET
// / "Connection terminated unexpectedly" on idle clients — they do NOT impact
// the user-facing request, which gets a fresh connection via withDbRetry. Log
// them as warn so real pool failures aren't drowned in idle-teardown noise.
const IDLE_TEARDOWN_PATTERN = /ETIMEDOUT|ECONNRESET|Connection terminated/i
pool.on("error", (err) => {
  const msg = err instanceof Error ? err.message : String(err)
  if (IDLE_TEARDOWN_PATTERN.test(msg)) {
    console.warn("[db] idle pool client torn down by server (transient):", msg)
    return
  }
  console.error("[db] pg pool error:", err)
})

// attachDatabasePool is only meaningful on Vercel Fluid compute. Import and invoke
// defensively so a missing/mismatched @vercel/functions runtime can never crash
// module init — a module-level throw here was producing 502s with no logs.
try {
  // Use require so a resolution failure is caught locally rather than failing the
  // whole module graph at bundle time.
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const vercelFns = require("@vercel/functions") as { attachDatabasePool?: (p: unknown) => void }
  if (typeof vercelFns?.attachDatabasePool === "function") {
    vercelFns.attachDatabasePool(pool)
  }
} catch (err) {
  console.warn("[db] attachDatabasePool unavailable, continuing without it:", err)
}

export const db = drizzle({ client: pool, schema: { ...schema, ...relations } })

// Export the underlying pg pool so one-shot scripts (e.g. the build-time anchor
// reconcile) can `await pool.end()` and let the process exit cleanly. In the
// serverless runtime the pool is kept warm and never explicitly ended.
export { pool }

// Re-export schema and relations for convenience
export { schema, relations }
