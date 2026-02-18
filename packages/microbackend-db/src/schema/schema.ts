import {
  pgTable,
  uuid,
  varchar,
  text,
  bigint,
  integer,
  numeric,
  jsonb,
  timestamp,
  index,
  unique,
} from "drizzle-orm/pg-core"
import { sql } from "drizzle-orm"

// ============================================================
// Microbackend: Blob Metadata
// ============================================================

export const developer_blob_metadata = pgTable("developer_blob_metadata", {
  id: uuid().defaultRandom().primaryKey().notNull(),
  game_id: uuid().notNull(),
  user_id: varchar({ length: 255 }),
  blob_url: text().notNull(),
  path_name: text().notNull(),
  content_type: varchar({ length: 100 }),
  size_bytes: bigint({ mode: 'number' }),
  metadata: jsonb(),
  created_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
  deleted_at: timestamp({ withTimezone: true, mode: 'string' }),
}, (table) => [
  index("idx_blob_meta_game").using("btree", table.game_id),
  index("idx_blob_meta_game_user").using("btree", table.game_id, table.user_id),
  index("idx_blob_meta_game_path").using("btree", table.game_id, table.path_name),
])

// ============================================================
// Microbackend: Workflow Definitions
// ============================================================

export const workflow_definitions = pgTable("workflow_definitions", {
  id: uuid().defaultRandom().primaryKey().notNull(),
  game_id: uuid().notNull(),
  owner_id: varchar({ length: 255 }).notNull(),
  name: varchar({ length: 100 }).notNull(),
  slug: varchar({ length: 100 }).notNull(),
  description: text(),
  definition_json: jsonb().notNull(),
  version: integer().default(1).notNull(),
  status: varchar({ length: 20 }).default('draft').notNull(),
  http_method: varchar({ length: 10 }).default('POST').notNull(),
  auth_mode: varchar({ length: 20 }).default('bearer').notNull(),
  rate_limit_rpm: integer().default(60),
  metadata: jsonb(),
  created_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
  updated_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
  published_at: timestamp({ withTimezone: true, mode: 'string' }),
  deleted_at: timestamp({ withTimezone: true, mode: 'string' }),
}, (table) => [
  index("idx_workflow_def_game").using("btree", table.game_id),
  index("idx_workflow_def_owner").using("btree", table.owner_id),
  index("idx_workflow_def_game_slug").using("btree", table.game_id, table.slug),
  index("idx_workflow_def_status").using("btree", table.status),
  unique("workflow_definitions_game_slug_unique").on(table.game_id, table.slug),
])

// ============================================================
// Microbackend: Workflow Executions
// ============================================================

export const workflow_executions = pgTable("workflow_executions", {
  id: uuid().defaultRandom().primaryKey().notNull(),
  workflow_id: uuid().notNull(),
  game_id: uuid().notNull(),
  caller_user_id: varchar({ length: 255 }),
  caller_token_id: text(),
  status: varchar({ length: 20 }).default('running').notNull(),
  input: jsonb(),
  output: jsonb(),
  error_message: text(),
  duration_ms: integer(),
  steps_executed: integer().default(0),
  created_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
  completed_at: timestamp({ withTimezone: true, mode: 'string' }),
}, (table) => [
  index("idx_workflow_exec_workflow").using("btree", table.workflow_id),
  index("idx_workflow_exec_game").using("btree", table.game_id),
  index("idx_workflow_exec_status").using("btree", table.status),
  index("idx_workflow_exec_created").using("btree", table.created_at.desc().nullsFirst().op("timestamptz_ops")),
])

// ============================================================
// Microbackend: Usage Metering
// ============================================================

export const microbackend_usage = pgTable("microbackend_usage", {
  id: uuid().defaultRandom().primaryKey().notNull(),
  game_id: uuid().notNull(),
  owner_id: varchar({ length: 255 }).notNull(),
  usage_type: varchar({ length: 30 }).notNull(),
  quantity: numeric({ precision: 16, scale: 8 }).notNull(),
  unit: varchar({ length: 20 }).notNull(),
  cost_usd: numeric({ precision: 16, scale: 8 }).default('0'),
  period_start: timestamp({ withTimezone: true, mode: 'string' }).notNull(),
  period_end: timestamp({ withTimezone: true, mode: 'string' }).notNull(),
  metadata: jsonb(),
  created_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
  index("idx_mb_usage_game").using("btree", table.game_id),
  index("idx_mb_usage_owner").using("btree", table.owner_id),
  index("idx_mb_usage_type").using("btree", table.usage_type),
  index("idx_mb_usage_period").using("btree", table.period_start, table.period_end),
])
