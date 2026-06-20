import { createHash } from "node:crypto"
import { readdir, readFile } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"
import * as dotenv from "dotenv"
import { Pool, type PoolClient } from "pg"

const packageDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const migrationsDir = path.join(packageDir, "migrations")

dotenv.config({ path: path.resolve(packageDir, "../../.env") })

const connectionString = process.env.DATABASE_URL
if (!connectionString) {
  throw new Error("DATABASE_URL is required")
}

const BASELINE_THROUGH = "0027_create_studio_provider_keys.sql"
const LOCK_NAME = "playkit-schema-migrations-v1"
const MIGRATION_TABLE = "playkit_schema_migrations"
const FILE_PATTERN = /^\d{4}[a-z]?_[a-z0-9_]+(?:\.deferred)?\.sql$/

type Mode = "up" | "baseline" | "deferred"

interface Migration {
  filename: string
  sql: string
  checksum: string
  deferred: boolean
  noTransaction: boolean
}

interface AppliedMigration {
  filename: string
  checksum: string
}

function checksum(content: string): string {
  return createHash("sha256").update(content).digest("hex")
}

async function loadMigrations(): Promise<Migration[]> {
  const filenames = (await readdir(migrationsDir))
    .filter((filename) => FILE_PATTERN.test(filename))
    .filter((filename) => !filename.endsWith(".down.sql"))
    .sort()

  const activePrefixes = new Map<string, string>()
  for (const filename of filenames.filter(
    (candidate) => candidate > BASELINE_THROUGH,
  )) {
    const prefix = filename.slice(0, 4)
    const previous = activePrefixes.get(prefix)
    if (previous) {
      throw new Error(
        `Duplicate migration prefix ${prefix}: ${previous}, ${filename}`,
      )
    }
    activePrefixes.set(prefix, filename)
  }

  return Promise.all(
    filenames.map(async (filename) => {
      const sql = await readFile(path.join(migrationsDir, filename), "utf8")
      return {
        filename,
        sql,
        checksum: checksum(sql),
        deferred: filename.endsWith(".deferred.sql"),
        noTransaction: sql.includes("-- playkit:no-transaction"),
      }
    }),
  )
}

async function ensureMigrationTable(client: PoolClient): Promise<void> {
  await client.query(`
    CREATE TABLE IF NOT EXISTS ${MIGRATION_TABLE} (
      filename text PRIMARY KEY,
      checksum text NOT NULL,
      execution_mode text NOT NULL,
      execution_ms integer NOT NULL DEFAULT 0,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `)
}

async function loadApplied(client: PoolClient): Promise<Map<string, AppliedMigration>> {
  const result = await client.query<AppliedMigration>(
    `SELECT filename, checksum FROM ${MIGRATION_TABLE} ORDER BY filename`,
  )
  return new Map(result.rows.map((row) => [row.filename, row]))
}

function splitStatements(sql: string): string[] {
  return sql
    .split(/^-- playkit:statement-breakpoint\s*$/m)
    .map((statement) => statement.trim())
    .filter(Boolean)
}

async function recordMigration(
  client: PoolClient,
  migration: Migration,
  executionMode: string,
  executionMs: number,
): Promise<void> {
  await client.query(
    `
      INSERT INTO ${MIGRATION_TABLE}
        (filename, checksum, execution_mode, execution_ms)
      VALUES ($1, $2, $3, $4)
    `,
    [migration.filename, migration.checksum, executionMode, executionMs],
  )
}

async function applyMigration(
  client: PoolClient,
  migration: Migration,
  executionMode: "up" | "deferred",
): Promise<void> {
  const startedAt = Date.now()

  if (migration.noTransaction) {
    for (const statement of splitStatements(migration.sql)) {
      await client.query(statement)
    }
    await recordMigration(
      client,
      migration,
      executionMode,
      Date.now() - startedAt,
    )
    return
  }

  await client.query("BEGIN")
  try {
    await client.query(migration.sql)
    await recordMigration(
      client,
      migration,
      executionMode,
      Date.now() - startedAt,
    )
    await client.query("COMMIT")
  } catch (error) {
    await client.query("ROLLBACK")
    throw error
  }
}

async function baseline(
  client: PoolClient,
  migrations: Migration[],
  applied: Map<string, AppliedMigration>,
): Promise<void> {
  const tableCheck = await client.query<{ tokens_table: string | null }>(
    "SELECT to_regclass('public.tokens')::text AS tokens_table",
  )
  if (!tableCheck.rows[0]?.tokens_table) {
    throw new Error(
      "Cannot baseline a database without public.tokens. Bootstrap the schema first.",
    )
  }

  const legacyMigrations = migrations.filter(
    (migration) =>
      !migration.deferred && migration.filename <= BASELINE_THROUGH,
  )

  await client.query("BEGIN")
  try {
    for (const migration of legacyMigrations) {
      if (applied.has(migration.filename)) continue
      await recordMigration(client, migration, "baseline", 0)
      console.log(`[baseline] ${migration.filename}`)
    }
    await client.query("COMMIT")
  } catch (error) {
    await client.query("ROLLBACK")
    throw error
  }
}

async function main(): Promise<void> {
  const mode = (process.argv[2] ?? "up") as Mode
  if (!["up", "baseline", "deferred"].includes(mode)) {
    throw new Error(`Unknown migration mode: ${mode}`)
  }

  const migrations = await loadMigrations()
  const pool = new Pool({ connectionString, max: 1 })
  const client = await pool.connect()

  try {
    await client.query("SELECT pg_advisory_lock(hashtext($1))", [LOCK_NAME])
    await ensureMigrationTable(client)
    const applied = await loadApplied(client)

    for (const migration of migrations) {
      const existing = applied.get(migration.filename)
      if (existing && existing.checksum !== migration.checksum) {
        throw new Error(
          `Applied migration checksum changed: ${migration.filename}`,
        )
      }
    }

    if (mode === "baseline") {
      await baseline(client, migrations, applied)
      return
    }

    if (applied.size === 0) {
      throw new Error(
        "Migration history is empty. For an existing database, run db:migrate:baseline first.",
      )
    }

    const latestApplied = [...applied.keys()].sort().at(-1)
    if (mode === "up") {
      const pending = migrations.filter(
        (migration) => !migration.deferred && !applied.has(migration.filename),
      )

      for (const migration of pending) {
        if (latestApplied && migration.filename < latestApplied) {
          throw new Error(
            `Out-of-order migration ${migration.filename}; latest applied is ${latestApplied}`,
          )
        }
        console.log(`[up] ${migration.filename}`)
        await applyMigration(client, migration, "up")
      }

      if (pending.length === 0) {
        console.log("Database is up to date.")
      }
      return
    }

    if (process.env.ALLOW_DESTRUCTIVE_MIGRATIONS !== "1") {
      throw new Error(
        "Deferred migrations require ALLOW_DESTRUCTIVE_MIGRATIONS=1",
      )
    }

    const requestedFilename = process.argv[3]
    const migration = migrations.find(
      (candidate) =>
        candidate.deferred && candidate.filename === requestedFilename,
    )
    if (!migration) {
      throw new Error(
        `Deferred migration not found or not specified: ${requestedFilename ?? "<missing>"}`,
      )
    }
    if (applied.has(migration.filename)) {
      console.log(`Already applied: ${migration.filename}`)
      return
    }

    console.log(`[deferred] ${migration.filename}`)
    await applyMigration(client, migration, "deferred")
  } finally {
    await client.query("SELECT pg_advisory_unlock(hashtext($1))", [LOCK_NAME]).catch(() => {})
    client.release()
    await pool.end()
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
