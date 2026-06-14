import { pgTable, index, foreignKey, uuid, text, numeric, jsonb, timestamp, uniqueIndex, check, varchar, boolean, unique, integer, date, inet, bigint, type AnyPgColumn, pgEnum } from "drizzle-orm/pg-core"
import { sql } from "drizzle-orm"

export const ticket_priority = pgEnum("ticket_priority", ['low', 'medium', 'high', 'urgent'])
export const ticket_status = pgEnum("ticket_status", ['open', 'pending', 'in_progress', 'resolved', 'closed', 'expired'])


export const credit_transactions = pgTable("credit_transactions", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	user_id: text().notNull(),
	amount: numeric({ precision: 10, scale:  2 }).notNull(),
	transaction_type: text().notNull(),
	description: text().notNull(),
	game_id: uuid(),
	token_id: text(),
	related_data: jsonb(),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
	index("idx_credit_transactions_created_at").using("btree", table.created_at.desc().nullsFirst().op("timestamptz_ops")),
	index("idx_credit_transactions_type").using("btree", table.transaction_type.asc().nullsLast().op("text_ops")),
	index("idx_credit_transactions_user_created").using("btree", table.user_id.asc().nullsLast().op("text_ops"), table.created_at.desc().nullsFirst().op("timestamptz_ops")),
	index("idx_credit_transactions_user_id").using("btree", table.user_id.asc().nullsLast().op("text_ops")),
	foreignKey({
			columns: [table.game_id],
			foreignColumns: [games.id],
			name: "credit_transactions_game_id_fkey"
		}).onDelete("set null"),
]);

export const games = pgTable("games", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	name: varchar({ length: 255 }).notNull(),
	// 创建人（最初建游戏的用户）。永不变更，仅作溯源——绝不用于计费/鉴权（用 owner_id）。
	initial_created_by: varchar({ length: 255 }).notNull(),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
	updated_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
	is_suspended: boolean().default(false),
	suspended_by: varchar({ length: 255 }),
	suspended_at: timestamp({ withTimezone: true, mode: 'string' }),
	suspension_reason: text(),
	is_hosted: boolean().default(false),
	hosted_by: text(),
	hosted_at: timestamp({ withTimezone: true, mode: 'string' }),
	hosting_reason: text(),
	discount_rate: numeric({ precision: 3, scale:  2 }).default('1.00').notNull(),
	description: text(),
	deleted_at: timestamp({ withTimezone: true, mode: 'string' }),
	enable_steam_auth: boolean().default(false),
	steam_app_id: varchar({ length: 20 }),
	steam_web_api_key: text(),
	game_short_name: varchar({ length: 32 }),
	enable_input_moderation: boolean().default(false),
	input_moderation_strategy: varchar({ length: 10 }).default('error'),
	enable_output_moderation: boolean().default(false),
	output_moderation_strategy: varchar({ length: 10 }).default('error'),
	billing_to: varchar({ length: 20 }).default('player'),
	billing_mode: varchar({ length: 50 }).default('on_demand'),
	// 权威所有者（个人=user_xxx / 组织=org_xxx）。计费/鉴权一律以此为准。
	owner_id: text().notNull(),
	title_id: text(),
	channel_type: varchar({ length: 20 }).default('standalone'),
	config_sync_source_id: text(),
	is_config_synced: boolean().default(false),
	parent_channel: text(),
	block_player_ai_access: boolean().default(false),
	notification_settings: jsonb().notNull().default({}),
	// 品牌素材：登录/授权页展示。icon_url=方形 Logo，promo_image_url=宣传图（登录页左侧大图）
	icon_url: text(),
	promo_image_url: text(),
}, (table) => [
	index("idx_games_channel_type").using("btree", table.channel_type.asc().nullsLast().op("text_ops")).where(sql`(deleted_at IS NULL)`),
	index("idx_games_config_sync_source").using("btree", table.config_sync_source_id.asc().nullsLast().op("text_ops")).where(sql`(deleted_at IS NULL)`),
	index("idx_games_created_at_not_deleted").using("btree", table.created_at.asc().nullsLast().op("timestamp_ops")).where(sql`(deleted_at IS NULL)`),
	index("idx_games_deleted_at").using("btree", table.deleted_at.asc().nullsLast().op("timestamp_ops")),
	index("idx_games_owner_id").using("btree", table.owner_id.asc().nullsLast().op("text_ops")).where(sql`(deleted_at IS NULL)`),
	index("idx_games_parent_channel").using("btree", table.parent_channel.asc().nullsLast().op("text_ops")).where(sql`(deleted_at IS NULL)`),
	uniqueIndex("idx_games_short_name_unique").using("btree", table.game_short_name.asc().nullsLast().op("text_ops")).where(sql`((game_short_name IS NOT NULL) AND (deleted_at IS NULL))`),
	index("idx_games_steam_enabled").using("btree", table.id.asc().nullsLast().op("uuid_ops")).where(sql`((enable_steam_auth = true) AND (deleted_at IS NULL))`),
	index("idx_games_suspended").using("btree", table.is_suspended.asc().nullsLast().op("bool_ops")),
	uniqueIndex("idx_games_title_channel").using("btree", table.title_id.asc().nullsLast().op("text_ops"), table.channel_type.asc().nullsLast().op("text_ops")).where(sql`((deleted_at IS NULL) AND (title_id IS NOT NULL))`),
	index("idx_games_title_id").using("btree", table.title_id.asc().nullsLast().op("text_ops")).where(sql`(deleted_at IS NULL)`),
	index("idx_games_initial_created_by").using("btree", table.initial_created_by.asc().nullsLast().op("text_ops")),
	index("idx_games_initial_created_by_not_deleted").using("btree", table.initial_created_by.asc().nullsLast().op("text_ops")).where(sql`(deleted_at IS NULL)`),
	check("chk_game_short_name_lowercase", sql`(game_short_name IS NULL) OR ((game_short_name)::text ~ '^[a-z]+$'::text)`),
	check("games_billing_to_check", sql`(billing_to)::text = ANY ((ARRAY['player'::character varying, 'developer'::character varying])::text[])`),
	check("games_billing_mode_check", sql`(billing_mode)::text = ANY ((ARRAY['on_demand'::character varying, 'iap'::character varying, 'free'::character varying])::text[])`),
	check("chk_games_channel_type", sql`(channel_type IS NULL) OR ((channel_type)::text = ANY ((ARRAY['standalone'::character varying, 'steam'::character varying, 'steam_release'::character varying, 'steam_demo'::character varying, 'steam_playtest'::character varying, 'ios'::character varying, 'android'::character varying, 'xbox'::character varying, 'playstation'::character varying, 'nintendo'::character varying, 'epic'::character varying])::text[]))`),
]);

// developer_logs table removed — logs migrated to Grafana Loki

export const tokens = pgTable("tokens", {
	id: text().primaryKey().notNull(),
	game_id: uuid(),
	user_uuid: varchar({ length: 255 }).notNull(),
	token_type: varchar({ length: 50 }).default('external').notNull(),
	is_active: boolean().default(true).notNull(),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
	last_used_at: timestamp({ withTimezone: true, mode: 'string' }),
	expires_at: timestamp({ withTimezone: true, mode: 'string' }),
	name: varchar({ length: 255 }),
	channel: varchar({ length: 50 }),
	scopes: text().array().notNull().default(sql`'{}'::text[]`),
	owner_id: varchar({ length: 255 }),
	created_by: varchar({ length: 255 }),
	available_balance_usd: numeric({ precision: 16, scale: 8 }),
	client_id: varchar({ length: 255 }),  // 创建此 token 的客户端来源
}, (table) => [
	index("idx_tokens_active").using("btree", table.is_active.asc().nullsLast().op("bool_ops")),
	index("idx_tokens_active_channel").using("btree", table.is_active.asc().nullsLast().op("bool_ops"), table.channel.asc().nullsLast().op("text_ops")),
	index("idx_tokens_channel").using("btree", table.channel.asc().nullsLast().op("text_ops")),
	index("idx_tokens_created_by").using("btree", table.created_by.asc().nullsLast().op("text_ops")),
	index("idx_tokens_game_id").using("btree", table.game_id.asc().nullsLast().op("uuid_ops")),
	index("idx_tokens_game_user").using("btree", table.game_id.asc().nullsLast().op("text_ops"), table.user_uuid.asc().nullsLast().op("uuid_ops")),
	index("idx_tokens_id").using("btree", table.id.asc().nullsLast().op("text_ops")),
	index("idx_tokens_owner_active").using("btree", table.owner_id.asc().nullsLast().op("text_ops"), table.is_active.asc().nullsLast().op("bool_ops")),
	index("idx_tokens_owner_created_by").using("btree", table.owner_id.asc().nullsLast().op("text_ops"), table.created_by.asc().nullsLast().op("text_ops")),
	index("idx_tokens_owner_id").using("btree", table.owner_id.asc().nullsLast().op("text_ops")),
	index("idx_tokens_scopes").using("gin", table.scopes.asc().nullsLast().op("array_ops")),
	index("idx_tokens_type").using("btree", table.token_type.asc().nullsLast().op("text_ops")),
	index("idx_tokens_user_type_game_channel").using("btree", table.user_uuid.asc().nullsLast().op("text_ops"), table.token_type.asc().nullsLast().op("uuid_ops"), table.game_id.asc().nullsLast().op("uuid_ops"), table.channel.asc().nullsLast().op("uuid_ops")),
	index("idx_tokens_user_uuid").using("btree", table.user_uuid.asc().nullsLast().op("text_ops")),
	foreignKey({
			columns: [table.game_id],
			foreignColumns: [games.id],
			name: "tokens_game_id_fkey"
		}).onDelete("cascade"),
]);

export const game_player_nicknames = pgTable("game_player_nicknames", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	game_id: uuid().notNull(),
	user_id: varchar({ length: 255 }).notNull(),
	nickname: varchar({ length: 16 }).notNull(),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
	updated_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
	index("idx_game_player_nicknames_game_user").using("btree", table.game_id.asc().nullsLast().op("uuid_ops"), table.user_id.asc().nullsLast().op("text_ops")),
	index("idx_game_player_nicknames_user").using("btree", table.user_id.asc().nullsLast().op("text_ops")),
	foreignKey({
			columns: [table.game_id],
			foreignColumns: [games.id],
			name: "game_player_nicknames_game_id_fkey"
		}).onDelete("cascade"),
	unique("game_player_nicknames_game_id_user_id_key").on(table.game_id, table.user_id),
]);

export const user_survey_responses = pgTable("user_survey_responses", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	user_id: varchar({ length: 255 }).notNull(),
	survey_version: varchar({ length: 20 }).default('v1').notNull(),
	responses: jsonb().default({}).notNull(),
	is_complete: boolean().default(false).notNull(),
	completed_at: timestamp({ withTimezone: true, mode: 'string' }),
	skipped_at: timestamp({ withTimezone: true, mode: 'string' }),
	skip_count: integer().default(0).notNull(),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
	index("idx_user_survey_responses_complete").using("btree", table.is_complete.asc().nullsLast().op("bool_ops")),
	index("idx_user_survey_responses_created_at").using("btree", table.created_at.desc().nullsFirst().op("timestamptz_ops")),
	index("idx_user_survey_responses_responses").using("gin", table.responses.asc().nullsLast().op("jsonb_ops")),
	index("idx_user_survey_responses_user_id").using("btree", table.user_id.asc().nullsLast().op("text_ops")),
	index("idx_user_survey_responses_version").using("btree", table.survey_version.asc().nullsLast().op("text_ops")),
	unique("unique_user_survey_version").on(table.user_id, table.survey_version),
]);

export const stripe_payments = pgTable("stripe_payments", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	user_id: text().notNull(),
	stripe_session_id: text().notNull(),
	stripe_payment_intent: text(),
	package_id: text().notNull(),
	credits_purchased: integer().notNull(),
	amount_paid: integer().notNull(),
	currency: text().default('usd').notNull(),
	status: text().default('pending').notNull(),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
	updated_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
	index("idx_stripe_payments_created_at").using("btree", table.created_at.asc().nullsLast().op("timestamptz_ops")),
	index("idx_stripe_payments_session_id").using("btree", table.stripe_session_id.asc().nullsLast().op("text_ops")),
	index("idx_stripe_payments_status").using("btree", table.status.asc().nullsLast().op("text_ops")),
	index("idx_stripe_payments_user_id").using("btree", table.user_id.asc().nullsLast().op("text_ops")),
	unique("stripe_payments_stripe_session_id_key").on(table.stripe_session_id),
]);


export const game_transfers = pgTable("game_transfers", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	game_id: uuid().notNull(),
	from_user_id: varchar({ length: 255 }).notNull(),
	to_user_id: varchar({ length: 255 }).notNull(),
	transferred_by: varchar({ length: 255 }).notNull(),
	transfer_reason: text(),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
	index("idx_game_transfers_game_id").using("btree", table.game_id.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.game_id],
			foreignColumns: [games.id],
			name: "game_transfers_game_id_fkey"
		}).onDelete("cascade"),
]);

export const admin_actions = pgTable("admin_actions", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	admin_user_id: varchar({ length: 255 }).notNull(),
	action_type: varchar({ length: 100 }).notNull(),
	target_type: varchar({ length: 50 }).notNull(),
	target_id: varchar({ length: 255 }).notNull(),
	details: jsonb(),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
	index("idx_admin_actions_admin_user").using("btree", table.admin_user_id.asc().nullsLast().op("text_ops")),
	index("idx_admin_actions_target").using("btree", table.target_type.asc().nullsLast().op("text_ops"), table.target_id.asc().nullsLast().op("text_ops")),
]);

// 系统发起的非员工平台事件（角色自动升级、Clerk 角色同步、离组吊销令牌、edu 升级、
// onboarding 等）。与 admin_actions（员工审计）分开，避免污染审计视图。
export const system_events = pgTable("system_events", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	event_type: varchar({ length: 100 }).notNull(),
	actor: varchar({ length: 255 }).notNull().default('system'),
	subject_user_id: varchar({ length: 255 }),
	target_type: varchar({ length: 50 }),
	target_id: varchar({ length: 255 }),
	details: jsonb(),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
	index("idx_system_events_created").using("btree", table.created_at.desc().nullsLast().op("timestamptz_ops")),
	index("idx_system_events_subject").using("btree", table.subject_user_id.asc().nullsLast().op("text_ops")),
	index("idx_system_events_type").using("btree", table.event_type.asc().nullsLast().op("text_ops")),
]);

export const _deprecated_user_credits = pgTable("_deprecated_user_credits", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	user_id: varchar({ length: 255 }).notNull(),
	credits: numeric({ precision: 10, scale:  2 }).default('20.00').notNull(),
	last_refresh_date: date().default(sql`CURRENT_DATE`),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
	updated_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
	index("idx_user_credits_user_id").using("btree", table.user_id.asc().nullsLast().op("text_ops")),
	unique("user_credits_user_id_key").on(table.user_id),
]);

export const refresh_tokens = pgTable("refresh_tokens", {
	id: text().primaryKey().notNull(),
	user_uuid: text().notNull(),
	game_id: uuid(),
	channel: varchar({ length: 50 }).notNull(),
	access_token_id: text().notNull(),
	expires_at: timestamp({ withTimezone: true, mode: 'string' }).notNull(),
	is_revoked: boolean().default(false),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).defaultNow(),
	last_used_at: timestamp({ withTimezone: true, mode: 'string' }),
	owner_id: varchar({ length: 255 }),
}, (table) => [
	index("idx_refresh_tokens_access").using("btree", table.access_token_id.asc().nullsLast().op("text_ops")),
	index("idx_refresh_tokens_expires").using("btree", table.expires_at.asc().nullsLast().op("timestamptz_ops")).where(sql`(is_revoked = false)`),
	index("idx_refresh_tokens_game").using("btree", table.game_id.asc().nullsLast().op("uuid_ops")).where(sql`(game_id IS NOT NULL)`),
	index("idx_refresh_tokens_owner_id").using("btree", table.owner_id.asc().nullsLast().op("text_ops")),
	index("idx_refresh_tokens_user").using("btree", table.user_uuid.asc().nullsLast().op("text_ops")),
	foreignKey({
			columns: [table.access_token_id],
			foreignColumns: [tokens.id],
			name: "fk_refresh_access"
		}).onDelete("cascade"),
]);

export const gift_codes = pgTable("gift_codes", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	code: varchar({ length: 20 }).notNull(),
	credits: numeric({ precision: 10, scale:  2 }).notNull(),
	max_uses: integer().default(1),
	current_uses: integer().default(0),
	created_by: varchar({ length: 255 }).notNull(),
	expires_at: timestamp({ withTimezone: true, mode: 'string' }),
	is_active: boolean().default(true),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
	updated_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
	index("idx_gift_codes_code").using("btree", table.code.asc().nullsLast().op("text_ops")),
	index("idx_gift_codes_created_by").using("btree", table.created_by.asc().nullsLast().op("text_ops")),
	unique("gift_codes_code_key").on(table.code),
]);

export const gift_code_redemptions = pgTable("gift_code_redemptions", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	gift_code_id: uuid(),
	user_id: varchar({ length: 255 }).notNull(),
	credits_received: numeric({ precision: 10, scale:  2 }).notNull(),
	redeemed_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
	index("idx_gift_code_redemptions_gift_code_id").using("btree", table.gift_code_id.asc().nullsLast().op("uuid_ops")),
	index("idx_gift_code_redemptions_user_id").using("btree", table.user_id.asc().nullsLast().op("text_ops")),
	foreignKey({
			columns: [table.gift_code_id],
			foreignColumns: [gift_codes.id],
			name: "gift_code_redemptions_gift_code_id_fkey"
		}),
	// 每个用户对同一兑换码只能兑换一次（DB 层强约束，防止并发重复入账）
	unique("gift_code_redemptions_gift_code_id_user_id_key").on(table.gift_code_id, table.user_id),
]);

export const device_auth_sessions = pgTable("device_auth_sessions", {
	id: text().primaryKey().notNull(),
	game_id: uuid(),
	code_challenge: text().notNull(),
	code_challenge_method: text().default('S256').notNull(),
	scope: text().default('player:play').notNull(),
	status: varchar({ length: 20 }).default('pending').notNull(),
	user_uuid: text(),
	token_id: text(),
	expires_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`(now() + '00:10:00'::interval)`).notNull(),
	poll_interval_seconds: integer().default(5).notNull(),
	last_polled_at: timestamp({ withTimezone: true, mode: 'string' }),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	authorized_at: timestamp({ withTimezone: true, mode: 'string' }),
	client_ip: text(),
	client_user_agent: text(),
	client_id: varchar({ length: 255 }),  // 来源客户端标识
	// 发起方 SDK（initiate 时取 X-SDK-Type 头落库，consent 页据此给针对性提示）
	sdk_type: varchar({ length: 32 }),
}, (table) => [
	index("idx_das_game").using("btree", table.game_id.asc().nullsLast().op("uuid_ops")),
	index("idx_das_status_expires").using("btree", table.status.asc().nullsLast().op("text_ops"), table.expires_at.asc().nullsLast().op("timestamptz_ops")).where(sql`((status)::text = 'pending'::text)`),
	index("idx_das_user").using("btree", table.user_uuid.asc().nullsLast().op("text_ops")).where(sql`(user_uuid IS NOT NULL)`),
	foreignKey({
			columns: [table.game_id],
			foreignColumns: [games.id],
			name: "fk_das_game"
		}).onDelete("cascade"),
	check("device_auth_sessions_status_check", sql`(status)::text = ANY ((ARRAY['pending'::character varying, 'authorized'::character varying, 'denied'::character varying, 'expired'::character varying, 'consumed'::character varying])::text[])`),
]);

export const developer_records = pgTable("developer_records", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	developer_account_id: uuid().notNull(),
	user_id: varchar().notNull(),
	game_id: uuid().notNull(),
	amount: numeric({ precision: 15, scale:  8 }).notNull(),
	balance_before: numeric({ precision: 15, scale:  8 }).notNull(),
	balance_after: numeric({ precision: 15, scale:  8 }).notNull(),
	model_name: text(),
	provider: text(),
	prompt_tokens: integer().default(0),
	completion_tokens: integer().default(0),
	total_tokens: integer().default(0),
	original_cost: numeric({ precision: 15, scale:  8 }),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
	model_usage_id: uuid().notNull(),
}, (table) => [
	index("idx_developer_records_created_at").using("btree", table.created_at.desc().nullsFirst().op("timestamptz_ops")),
	index("idx_developer_records_developer_account_id").using("btree", table.developer_account_id.asc().nullsLast().op("uuid_ops")),
	index("idx_developer_records_game_id").using("btree", table.game_id.asc().nullsLast().op("uuid_ops")),
	index("idx_developer_records_model_usage_id").using("btree", table.model_usage_id.asc().nullsLast().op("uuid_ops")),
	index("idx_developer_records_user_id").using("btree", table.user_id.asc().nullsLast().op("text_ops")),
	foreignKey({
			columns: [table.developer_account_id],
			foreignColumns: [_deprecated_developer_accounts.id],
			name: "developer_records_developer_account_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.game_id],
			foreignColumns: [games.id],
			name: "developer_records_game_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.model_usage_id],
			foreignColumns: [model_usage.id],
			name: "developer_records_model_usage_id_fkey"
		}).onDelete("cascade"),
	check("check_amount_positive", sql`amount > (0)::numeric`),
	check("check_balance_consistency", sql`balance_after = (balance_before - amount)`),
]);

export const developer_gift_claims = pgTable("developer_gift_claims", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	user_id: varchar().notNull(),
	gift_type_id: uuid().notNull(),
	claimed_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
	amount_claimed: numeric({ precision: 10, scale:  2 }).default('0'),
	status: varchar({ length: 50 }).default('claimed'),
	metadata: jsonb().default({}),
	processed_at: timestamp({ withTimezone: true, mode: 'string' }),
}, (table) => [
	index("idx_developer_gift_claims_gift_type_id").using("btree", table.gift_type_id.asc().nullsLast().op("uuid_ops")),
	index("idx_developer_gift_claims_status").using("btree", table.status.asc().nullsLast().op("text_ops")),
	index("idx_developer_gift_claims_user_id").using("btree", table.user_id.asc().nullsLast().op("text_ops")),
	foreignKey({
			columns: [table.gift_type_id],
			foreignColumns: [developer_gift_types.id],
			name: "developer_gift_claims_gift_type_id_fkey"
		}).onDelete("cascade"),
	unique("developer_gift_claims_user_id_gift_type_id_key").on(table.user_id, table.gift_type_id),
]);

export const unified_transactions = pgTable("unified_transactions", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	wallet_id: uuid().notNull(),
	user_id: varchar({ length: 255 }).notNull(),
	transaction_type: varchar({ length: 50 }).notNull(),
	amount_usd: numeric({ precision: 16, scale:  8 }).notNull(),
	balance_before_usd: numeric({ precision: 16, scale:  8 }).notNull(),
	balance_after_usd: numeric({ precision: 16, scale:  8 }).notNull(),
	game_id: uuid(),
	model_usage_id: uuid(),
	payment_method: varchar({ length: 50 }),
	payment_id: varchar({ length: 255 }),
	payment_intent: varchar({ length: 255 }),
	stripe_currency: varchar({ length: 10 }),
	stripe_amount: numeric({ precision: 12, scale:  2 }),
	model_name: text(),
	provider: text(),
	prompt_tokens: integer(),
	completion_tokens: integer(),
	total_tokens: integer(),
	description: text(),
	metadata: jsonb(),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
	owner_id: varchar({ length: 255 }),
	exclusive_game_id: uuid(),
	exclusive_charged_usd: numeric({ precision: 16, scale: 8 }),
	general_charged_usd: numeric({ precision: 16, scale: 8 }),
}, (table) => [
	index("idx_unified_transactions_created_at").using("btree", table.created_at.desc().nullsFirst().op("timestamptz_ops")),
	index("idx_unified_transactions_game_id").using("btree", table.game_id.asc().nullsLast().op("uuid_ops")),
	index("idx_unified_transactions_owner_created").using("btree", table.owner_id.asc().nullsLast().op("text_ops"), table.created_at.desc().nullsFirst().op("timestamptz_ops")),
	index("idx_unified_transactions_owner_id").using("btree", table.owner_id.asc().nullsLast().op("text_ops")),
	index("idx_unified_transactions_type").using("btree", table.transaction_type.asc().nullsLast().op("text_ops")),
	index("idx_unified_transactions_user_created").using("btree", table.user_id.asc().nullsLast().op("text_ops"), table.created_at.desc().nullsFirst().op("timestamptz_ops")),
	index("idx_unified_transactions_user_id").using("btree", table.user_id.asc().nullsLast().op("text_ops")),
	index("idx_unified_transactions_wallet_id").using("btree", table.wallet_id.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.wallet_id],
			foreignColumns: [unified_wallet.id],
			name: "unified_transactions_wallet_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.game_id],
			foreignColumns: [games.id],
			name: "unified_transactions_game_id_fkey"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.model_usage_id],
			foreignColumns: [model_usage.id],
			name: "unified_transactions_model_usage_id_fkey"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.exclusive_game_id],
			foreignColumns: [games.id],
			name: "unified_transactions_exclusive_game_id_fkey"
		}).onDelete("set null"),
]);

export const wallet_migration_audit = pgTable("wallet_migration_audit", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	user_id: varchar({ length: 255 }).notNull(),
	old_developer_balance_cny: numeric({ precision: 10, scale:  2 }),
	old_developer_total_recharged_cny: numeric({ precision: 10, scale:  2 }),
	old_developer_total_consumed_cny: numeric({ precision: 10, scale:  2 }),
	old_player_credits: numeric({ precision: 10, scale:  2 }),
	converted_developer_usd: numeric({ precision: 16, scale:  8 }),
	converted_player_usd: numeric({ precision: 16, scale:  8 }),
	total_migrated_usd: numeric({ precision: 16, scale:  8 }),
	cny_to_usd_rate: numeric({ precision: 10, scale:  6 }).default('0.142857'),
	credits_to_cny_rate: numeric({ precision: 10, scale:  6 }).default('0.1'),
	status: varchar({ length: 20 }).default('pending'),
	error_message: text(),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
	completed_at: timestamp({ withTimezone: true, mode: 'string' }),
	owner_id: varchar({ length: 255 }),
}, (table) => [
	index("idx_wallet_migration_audit_status").using("btree", table.status.asc().nullsLast().op("text_ops")),
	index("idx_wallet_migration_audit_user_id").using("btree", table.user_id.asc().nullsLast().op("text_ops")),
]);

export const developer_gift_types = pgTable("developer_gift_types", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	name: varchar({ length: 100 }).notNull(),
	display_name: varchar({ length: 200 }).notNull(),
	description: text(),
	gift_type: varchar({ length: 50 }).notNull(),
	amount: numeric({ precision: 10, scale:  2 }).default('0'),
	metadata: jsonb().default({}),
	is_active: boolean().default(true),
	auto_claim: boolean().default(false),
	claim_condition: jsonb().default({}),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
	updated_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
	index("idx_developer_gift_types_active").using("btree", table.is_active.asc().nullsLast().op("bool_ops")),
	index("idx_developer_gift_types_name").using("btree", table.name.asc().nullsLast().op("text_ops")),
	unique("developer_gift_types_name_key").on(table.name),
]);

export const pending_payments = pgTable("pending_payments", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	session_id: varchar({ length: 255 }).notNull(),
	user_id: varchar({ length: 255 }).notNull(),
	account_type: varchar({ length: 20 }).notNull(),
	currency: varchar({ length: 10 }).notNull(),
	amount: numeric({ precision: 10, scale:  2 }).notNull(),
	credits_granted: numeric({ precision: 10, scale:  2 }),
	promotion_id: uuid(),
	original_amount: numeric({ precision: 10, scale:  2 }),
	discount_amount: numeric({ precision: 10, scale:  2 }),
	player_token: varchar({ length: 255 }),
	status: varchar({ length: 20 }).default('pending'),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).defaultNow(),
	completed_at: timestamp({ withTimezone: true, mode: 'string' }),
	expires_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`(now() + '24:00:00'::interval)`),
	metadata: jsonb(),
	payment_intent: varchar({ length: 255 }),
	amount_usd: numeric({ precision: 16, scale:  8 }),
}, (table) => [
	index("idx_pending_payments_expires").using("btree", table.expires_at.asc().nullsLast().op("timestamptz_ops")).where(sql`((status)::text = 'pending'::text)`),
	index("idx_pending_payments_payment_intent").using("btree", table.payment_intent.asc().nullsLast().op("text_ops")).where(sql`(payment_intent IS NOT NULL)`),
	index("idx_pending_payments_session").using("btree", table.session_id.asc().nullsLast().op("text_ops")),
	index("idx_pending_payments_status").using("btree", table.status.asc().nullsLast().op("text_ops")),
	index("idx_pending_payments_user").using("btree", table.user_id.asc().nullsLast().op("text_ops")),
	unique("pending_payments_session_id_key").on(table.session_id),
	check("pending_payments_amount_check", sql`amount >= (0)::numeric`),
	check("pending_payments_credits_granted_check", sql`credits_granted >= (0)::numeric`),
	check("pending_payments_currency_check", sql`(currency)::text = ANY ((ARRAY['cny'::character varying, 'usd'::character varying])::text[])`),
	check("pending_payments_status_check", sql`(status)::text = ANY ((ARRAY['pending'::character varying, 'completed'::character varying, 'failed'::character varying, 'expired'::character varying])::text[])`),
	check("pending_payments_account_type_check", sql`(account_type)::text = ANY ((ARRAY['player'::character varying, 'developer'::character varying, 'unified'::character varying])::text[])`),
]);

export const unified_wallet = pgTable("unified_wallet", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	user_id: varchar({ length: 255 }).notNull(),
	balance_usd: numeric({ precision: 16, scale:  8 }).default('0.00000000').notNull(),
	total_recharged_usd: numeric({ precision: 16, scale:  8 }).default('0.00000000').notNull(),
	total_consumed_usd: numeric({ precision: 16, scale:  8 }).default('0.00000000').notNull(),
	is_active: boolean().default(true).notNull(),
	migrated_from_developer_cny: numeric({ precision: 10, scale:  2 }),
	migrated_from_player_credits: numeric({ precision: 10, scale:  2 }),
	migration_timestamp: timestamp({ withTimezone: true, mode: 'string' }),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
	updated_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
	last_daily_refresh: date(),
	owner_id: varchar({ length: 255 }).notNull(),
	max_overdraft_usd: numeric({ precision: 16, scale: 8 }).default('10.00000000'),
	is_ai_blocked: boolean().default(false).notNull(),
}, (table) => [
	index("idx_unified_wallet_active").using("btree", table.is_active.asc().nullsLast().op("bool_ops")),
	uniqueIndex("idx_unified_wallet_owner_id").using("btree", table.owner_id.asc().nullsLast().op("text_ops")),
	index("idx_unified_wallet_owner_id_active").using("btree", table.owner_id.asc().nullsLast().op("text_ops"), table.is_active.asc().nullsLast().op("bool_ops")),
	index("idx_unified_wallet_user_id").using("btree", table.user_id.asc().nullsLast().op("text_ops")),
	unique("unified_wallet_user_id_key").on(table.user_id),
	index("idx_unified_wallet_ai_blocked").using("btree", table.owner_id.asc().nullsLast().op("text_ops")).where(sql`is_ai_blocked = true`),
	// Removed all check constraints due to existing data inconsistencies
	// These constraints conflict with business requirements (overdraft) and historical data
	// check("check_unified_wallet_balance_non_negative", sql`balance_usd >= (0)::numeric`),
	// check("check_unified_wallet_recharged_non_negative", sql`total_recharged_usd >= (0)::numeric`),
	// check("check_unified_wallet_consumed_non_negative", sql`total_consumed_usd >= (0)::numeric`),
]);

export const unified_wallet_exclusive_balances = pgTable("unified_wallet_exclusive_balances", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	wallet_id: uuid().notNull(),
	game_id: uuid().notNull(),
	balance_usd: numeric({ precision: 16, scale:  8 }).default('0.00000000').notNull(),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
	updated_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
	index("idx_exclusive_balances_wallet").using("btree", table.wallet_id.asc().nullsLast().op("uuid_ops")),
	index("idx_exclusive_balances_game").using("btree", table.game_id.asc().nullsLast().op("uuid_ops")),
	unique("unified_wallet_exclusive_balances_wallet_id_game_id_key").on(table.wallet_id, table.game_id),
	foreignKey({
			columns: [table.wallet_id],
			foreignColumns: [unified_wallet.id],
			name: "unified_wallet_exclusive_balances_wallet_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.game_id],
			foreignColumns: [games.id],
			name: "unified_wallet_exclusive_balances_game_id_fkey"
		}).onDelete("cascade"),
]);

export const _deprecated_developer_accounts = pgTable("_deprecated_developer_accounts", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	user_id: varchar().notNull(),
	balance: numeric({ precision: 15, scale:  8 }).default('0.00').notNull(),
	total_recharged: numeric({ precision: 15, scale:  8 }).default('0.00').notNull(),
	total_consumed: numeric({ precision: 15, scale:  8 }).default('0.00').notNull(),
	is_active: boolean().default(true).notNull(),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
	updated_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
	index("idx_developer_accounts_active").using("btree", table.is_active.asc().nullsLast().op("bool_ops")),
	index("idx_developer_accounts_user_id").using("btree", table.user_id.asc().nullsLast().op("text_ops")),
	unique("developer_accounts_user_id_key").on(table.user_id),
]);

export const verification_sessions = pgTable("verification_sessions", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	identifier: text().notNull(),
	identifier_type: varchar({ length: 10 }).notNull(),
	clerk_session_id: text(),
	clerk_session_type: varchar({ length: 20 }),
	attempts: integer().default(0),
	max_attempts: integer().default(5),
	last_sent_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
	expires_at: timestamp({ withTimezone: true, mode: 'string' }).notNull(),
	is_used: boolean().default(false),
	ip_address: inet(),
	user_agent: text(),
	clerk_cookies: text(),
	code_hash: text(),
	clerk_user_id: text(),
	game_id: uuid(),
}, (table) => [
	index("idx_verification_sessions_clerk_session_id").using("btree", table.clerk_session_id.asc().nullsLast().op("text_ops")),
	index("idx_verification_sessions_clerk_user_id").using("btree", table.clerk_user_id.asc().nullsLast().op("text_ops")),
	index("idx_verification_sessions_code_hash").using("btree", table.code_hash.asc().nullsLast().op("text_ops")).where(sql`(code_hash IS NOT NULL)`),
	index("idx_verification_sessions_created_at").using("btree", table.created_at.asc().nullsLast().op("timestamp_ops")),
	index("idx_verification_sessions_expires_at").using("btree", table.expires_at.asc().nullsLast().op("timestamp_ops")),
	index("idx_verification_sessions_game_id").using("btree", table.game_id.asc().nullsLast().op("uuid_ops")),
	index("idx_verification_sessions_identifier").using("btree", table.identifier.asc().nullsLast().op("text_ops")),
	check("verification_sessions_identifier_type_check", sql`(identifier_type)::text = ANY ((ARRAY['phone'::character varying, 'email'::character varying])::text[])`),
	check("verification_sessions_clerk_session_type_check", sql`(clerk_session_type)::text = ANY ((ARRAY['sign_in'::character varying, 'sign_up'::character varying])::text[])`),
]);

export const model_usage = pgTable("model_usage", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	// Legacy anchor id. FK to platform_model_templates dropped (migration 0020);
	// no longer written. Records bind to the model via model_name.
	template_id: uuid(),
	game_id: uuid(),
	user_id: text().notNull(),
	model_name: text().notNull(),
	provider: text().notNull(),
	prompt_tokens: integer().default(0).notNull(),
	completion_tokens: integer().default(0).notNull(),
	total_tokens: integer().default(0).notNull(),
	total_cost_usd: numeric({ precision: 10, scale:  4 }).default('0.0000').notNull(),
	input_cost_snapshot: numeric({ precision: 10, scale:  4 }).default('0.0000').notNull(),
	output_cost_snapshot: numeric({ precision: 10, scale:  4 }).default('0.0000').notNull(),
	cny_cost_per_call_snapshot: numeric({ precision: 10, scale:  4 }).default('0.0000').notNull(),
	discount_rate_snapshot: numeric({ precision: 5, scale:  4 }).default('1.0000').notNull(),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
	usd_cost_per_call_snapshot: numeric({ precision: 10, scale:  8 }).default('0.00000000'),
	billed_to: varchar({ length: 255 }),
	requested_model_name: varchar({ length: 255 }),
	actual_template_id: uuid(),
	selection_reason: varchar({ length: 50 }),
	request_id: varchar({ length: 255 }),
}, (table) => [
	index("idx_model_usage_billed_to").using("btree", table.billed_to.asc().nullsLast().op("text_ops")),
	index("idx_model_usage_billed_to_created").using("btree", table.billed_to.asc().nullsLast().op("text_ops"), table.created_at.desc().nullsFirst().op("timestamptz_ops")),
	index("idx_model_usage_created_at").using("btree", table.created_at.desc().nullsFirst().op("timestamptz_ops")),
	index("idx_model_usage_game_created").using("btree", table.game_id.asc().nullsLast().op("uuid_ops"), table.created_at.desc().nullsFirst().op("uuid_ops")),
	index("idx_model_usage_game_id").using("btree", table.game_id.asc().nullsLast().op("uuid_ops")),
	index("idx_model_usage_selection_reason").using("btree", table.selection_reason.asc().nullsLast().op("text_ops"), table.created_at.desc().nullsFirst().op("timestamptz_ops")).where(sql`(selection_reason IS NOT NULL)`),
	foreignKey({
			columns: [table.game_id],
			foreignColumns: [games.id],
			name: "model_usage_game_id_fkey"
		}).onDelete("cascade"),
]);

export const model_requests = pgTable("model_requests", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	user_id: varchar({ length: 255 }).notNull(),
	model_id: varchar({ length: 255 }).notNull(),
	model_name: varchar({ length: 255 }).notNull(),
	model_type: varchar({ length: 50 }),
	is_custom: boolean().default(false),
	reason: text(),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
	index("idx_model_requests_created_at").using("btree", table.created_at.asc().nullsLast().op("timestamptz_ops")),
	index("idx_model_requests_user_id").using("btree", table.user_id.asc().nullsLast().op("text_ops")),
]);

export const provider_keys = pgTable("provider_keys", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	provider: varchar({ length: 100 }).notNull(),
	key_name: varchar({ length: 255 }).notNull(),
	description: text(),
	encrypted_api_key: text().notNull(),
	is_active: boolean().default(true),
	usage_count: integer().default(0),
	consecutive_errors: integer().default(0),
	last_used_at: timestamp({ withTimezone: true, mode: 'string' }),
	last_success_at: timestamp({ withTimezone: true, mode: 'string' }),
	last_error_at: timestamp({ withTimezone: true, mode: 'string' }),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
	updated_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
	expires_at: timestamp({ withTimezone: true, mode: 'string' }),
}, (table) => [
	index("idx_provider_keys_active").using("btree", table.is_active.asc().nullsLast().op("bool_ops")),
	index("idx_provider_keys_expires_at").using("btree", table.expires_at.asc().nullsLast().op("timestamp_ops")).where(sql`(expires_at IS NOT NULL)`),
	index("idx_provider_keys_provider").using("btree", table.provider.asc().nullsLast().op("text_ops")),
	index("idx_provider_keys_provider_active").using("btree", table.provider.asc().nullsLast().op("text_ops"), table.is_active.asc().nullsLast().op("text_ops")),
	unique("provider_keys_provider_key_name_key").on(table.provider, table.key_name),
]);

export const ticket_replies = pgTable("ticket_replies", {
	id: varchar({ length: 36 }).default(sql`gen_random_uuid()`).primaryKey().notNull(),
	ticket_id: varchar({ length: 36 }).notNull(),
	content: text().notNull(),
	author_id: varchar({ length: 255 }).notNull(),
	author_email: varchar({ length: 255 }).notNull(),
	author_name: varchar({ length: 255 }),
	author_role: varchar({ length: 50 }),
	reply_type: varchar({ length: 50 }).default('comment'),
	attachments: jsonb().default([]),
	is_internal: boolean().default(false),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).defaultNow(),
	updated_at: timestamp({ withTimezone: true, mode: 'string' }).defaultNow(),
	metadata: jsonb().default({}),
}, (table) => [
	index("idx_ticket_replies_author").using("btree", table.author_id.asc().nullsLast().op("text_ops")),
	index("idx_ticket_replies_created").using("btree", table.created_at.asc().nullsLast().op("timestamptz_ops")),
	index("idx_ticket_replies_ticket").using("btree", table.ticket_id.asc().nullsLast().op("text_ops")),
	foreignKey({
			columns: [table.ticket_id],
			foreignColumns: [tickets.id],
			name: "ticket_replies_ticket_id_fkey"
		}).onDelete("cascade"),
]);

export const ticket_categories = pgTable("ticket_categories", {
	id: varchar({ length: 36 }).default(sql`gen_random_uuid()`).primaryKey().notNull(),
	name: varchar({ length: 100 }).notNull(),
	description: text(),
	icon: varchar({ length: 50 }),
	color: varchar({ length: 20 }),
	sort_order: integer().default(0),
	is_active: boolean().default(true),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).defaultNow(),
	updated_at: timestamp({ withTimezone: true, mode: 'string' }).defaultNow(),
}, (table) => [
	unique("ticket_categories_name_key").on(table.name),
]);

export const ticket_category_maintainers = pgTable("ticket_category_maintainers", {
	id: varchar({ length: 36 }).default(sql`gen_random_uuid()`).primaryKey().notNull(),
	category_id: varchar({ length: 36 }).notNull(),
	user_id: varchar({ length: 255 }).notNull(),
	user_email: varchar({ length: 255 }).notNull(),
	user_name: varchar({ length: 255 }),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).defaultNow(),
}, (table) => [
	foreignKey({
			columns: [table.category_id],
			foreignColumns: [ticket_categories.id],
			name: "ticket_category_maintainers_category_id_fkey"
		}).onDelete("cascade"),
	unique("ticket_category_maintainers_category_id_user_id_key").on(table.category_id, table.user_id),
]);

export const tickets = pgTable("tickets", {
	id: varchar({ length: 36 }).default(sql`gen_random_uuid()`).primaryKey().notNull(),
	ticket_number: varchar({ length: 20 }).notNull(),
	title: varchar({ length: 255 }).notNull(),
	description: text().notNull(),
	category_id: varchar({ length: 36 }).notNull(),
	priority: ticket_priority().default('medium'),
	status: ticket_status().default('open'),
	submitter_id: varchar({ length: 255 }).notNull(),
	submitter_email: varchar({ length: 255 }).notNull(),
	submitter_name: varchar({ length: 255 }),
	assigned_to: varchar({ length: 255 }),
	assigned_at: timestamp({ withTimezone: true, mode: 'string' }),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).defaultNow(),
	updated_at: timestamp({ withTimezone: true, mode: 'string' }).defaultNow(),
	resolved_at: timestamp({ withTimezone: true, mode: 'string' }),
	closed_at: timestamp({ withTimezone: true, mode: 'string' }),
	expired_at: timestamp({ withTimezone: true, mode: 'string' }),
	last_reply_by: varchar({ length: 255 }),
	last_reply_at: timestamp({ withTimezone: true, mode: 'string' }).defaultNow(),
	last_submitter_reply_at: timestamp({ withTimezone: true, mode: 'string' }).defaultNow(),
	tags: text().array(),
	metadata: jsonb().default({}),
}, (table) => [
	index("idx_tickets_assigned").using("btree", table.assigned_to.asc().nullsLast().op("text_ops")),
	index("idx_tickets_category").using("btree", table.category_id.asc().nullsLast().op("text_ops")),
	index("idx_tickets_created_at").using("btree", table.created_at.asc().nullsLast().op("timestamptz_ops")),
	index("idx_tickets_last_submitter_reply").using("btree", table.last_submitter_reply_at.asc().nullsLast().op("timestamptz_ops")),
	index("idx_tickets_number").using("btree", table.ticket_number.asc().nullsLast().op("text_ops")),
	index("idx_tickets_status").using("btree", table.status.asc().nullsLast().op("enum_ops")),
	index("idx_tickets_submitter").using("btree", table.submitter_id.asc().nullsLast().op("text_ops")),
	foreignKey({
			columns: [table.category_id],
			foreignColumns: [ticket_categories.id],
			name: "tickets_category_id_fkey"
		}),
	unique("tickets_ticket_number_key").on(table.ticket_number),
	check("valid_status_transitions", sql`(status = 'open'::ticket_status) OR (status = 'pending'::ticket_status) OR (status = 'in_progress'::ticket_status) OR (status = 'resolved'::ticket_status) OR (status = 'closed'::ticket_status) OR (status = 'expired'::ticket_status)`),
]);

export const ticket_status_history = pgTable("ticket_status_history", {
	id: varchar({ length: 36 }).default(sql`gen_random_uuid()`).primaryKey().notNull(),
	ticket_id: varchar({ length: 36 }).notNull(),
	from_status: ticket_status(),
	to_status: ticket_status().notNull(),
	changed_by: varchar({ length: 255 }).notNull(),
	changed_by_email: varchar({ length: 255 }),
	changed_by_name: varchar({ length: 255 }),
	reason: text(),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).defaultNow(),
}, (table) => [
	foreignKey({
			columns: [table.ticket_id],
			foreignColumns: [tickets.id],
			name: "ticket_status_history_ticket_id_fkey"
		}).onDelete("cascade"),
]);

export const ticket_subscriptions = pgTable("ticket_subscriptions", {
	id: varchar({ length: 36 }).default(sql`gen_random_uuid()`).primaryKey().notNull(),
	ticket_id: varchar({ length: 36 }).notNull(),
	user_id: varchar({ length: 255 }).notNull(),
	user_email: varchar({ length: 255 }).notNull(),
	notification_types: text().array().default(["RAY['reply'::text", "'status_change'::text", "'assignment'::tex"]),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).defaultNow(),
}, (table) => [
	index("idx_ticket_subscriptions_ticket").using("btree", table.ticket_id.asc().nullsLast().op("text_ops")),
	index("idx_ticket_subscriptions_user").using("btree", table.user_id.asc().nullsLast().op("text_ops")),
	foreignKey({
			columns: [table.ticket_id],
			foreignColumns: [tickets.id],
			name: "ticket_subscriptions_ticket_id_fkey"
		}).onDelete("cascade"),
	unique("ticket_subscriptions_ticket_id_user_id_key").on(table.ticket_id, table.user_id),
]);

export const ticket_attachments = pgTable("ticket_attachments", {
	id: varchar({ length: 36 }).default(sql`gen_random_uuid()`).primaryKey().notNull(),
	ticket_id: varchar({ length: 36 }).notNull(),
	reply_id: varchar({ length: 36 }),
	file_name: varchar({ length: 255 }).notNull(),
	file_url: varchar({ length: 500 }).notNull(),
	file_size: integer(),
	file_type: varchar({ length: 100 }),
	uploaded_by: varchar({ length: 255 }).notNull(),
	uploaded_by_email: varchar({ length: 255 }),
	uploaded_at: timestamp({ withTimezone: true, mode: 'string' }).defaultNow(),
}, (table) => [
	foreignKey({
			columns: [table.ticket_id],
			foreignColumns: [tickets.id],
			name: "ticket_attachments_ticket_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.reply_id],
			foreignColumns: [ticket_replies.id],
			name: "ticket_attachments_reply_id_fkey"
		}).onDelete("cascade"),
]);

export const sdk_versions = pgTable("sdk_versions", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	platform: varchar({ length: 50 }).notNull(),
	version: varchar({ length: 50 }).notNull(),
	release_tag: varchar({ length: 100 }).notNull(),
	channel: varchar({ length: 50 }).default('stable').notNull(),
	download_url: text(),
	changelog: text(),
	status: varchar({ length: 20 }).default('draft').notNull(),
	min_engine_version: varchar({ length: 50 }),
	created_by: varchar({ length: 255 }).notNull(),
	published_by: varchar({ length: 255 }),
	published_at: timestamp({ withTimezone: true, mode: 'string' }),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updated_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	is_recommended: boolean().default(false).notNull(),
	deprecation_reason: text(),
}, (table) => [
	index("idx_sdk_versions_channel").using("btree", table.channel.asc().nullsLast().op("text_ops")),
	index("idx_sdk_versions_is_recommended").using("btree", table.is_recommended.asc().nullsLast().op("bool_ops")),
	index("idx_sdk_versions_platform").using("btree", table.platform.asc().nullsLast().op("text_ops")),
	index("idx_sdk_versions_platform_channel").using("btree", table.platform.asc().nullsLast().op("text_ops"), table.channel.asc().nullsLast().op("text_ops")),
	index("idx_sdk_versions_platform_channel_recommended").using("btree", table.platform.asc().nullsLast().op("bool_ops"), table.channel.asc().nullsLast().op("text_ops"), table.is_recommended.asc().nullsLast().op("bool_ops")),
	index("idx_sdk_versions_platform_channel_status").using("btree", table.platform.asc().nullsLast().op("text_ops"), table.channel.asc().nullsLast().op("text_ops"), table.status.asc().nullsLast().op("text_ops")),
	index("idx_sdk_versions_status").using("btree", table.status.asc().nullsLast().op("text_ops")),
	unique("unique_platform_version").on(table.platform, table.version),
	check("valid_status", sql`(status)::text = ANY ((ARRAY['draft'::character varying, 'published'::character varying, 'deprecated'::character varying])::text[])`),
	check("valid_platform", sql`(platform)::text = ANY ((ARRAY['javascript'::character varying, 'unity'::character varying, 'godot'::character varying, 'unreal'::character varying])::text[])`),
]);

export const model_reroutes = pgTable("model_reroutes", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	source_model_name: varchar({ length: 255 }).notNull(),
	target_model_name: varchar({ length: 255 }).notNull(),
	is_active: boolean().default(true),
	reason: text(),
	created_by: varchar({ length: 255 }).notNull(),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).defaultNow(),
	updated_at: timestamp({ withTimezone: true, mode: 'string' }).defaultNow(),
	reroute_type: varchar({ length: 50 }).default('alias').notNull(),
}, (table) => [
	index("idx_model_reroutes_active").using("btree", table.is_active.asc().nullsLast().op("bool_ops")),
	index("idx_model_reroutes_source").using("btree", table.source_model_name.asc().nullsLast().op("text_ops")),
	index("idx_model_reroutes_source_active").using("btree", table.source_model_name.asc().nullsLast().op("text_ops"), table.is_active.asc().nullsLast().op("bool_ops")),
	index("idx_model_reroutes_type").using("btree", table.reroute_type.asc().nullsLast().op("text_ops"), table.is_active.asc().nullsLast().op("bool_ops")).where(sql`(is_active = true)`),
	check("valid_reroute_type", sql`(reroute_type)::text = ANY ((ARRAY['alias'::character varying, 'default_models'::character varying, 'temporary'::character varying])::text[])`),
]);

export const developer_recharge_records = pgTable("developer_recharge_records", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	developer_account_id: uuid().notNull(),
	user_id: varchar().notNull(),
	amount: numeric({ precision: 10, scale:  2 }).notNull(),
	balance_before: numeric({ precision: 10, scale:  2 }).notNull(),
	balance_after: numeric({ precision: 10, scale:  2 }).notNull(),
	payment_method: varchar({ length: 50 }),
	payment_id: varchar({ length: 255 }),
	payment_intent: varchar({ length: 255 }),
	description: text(),
	status: varchar({ length: 20 }).default('completed'),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
	index("idx_developer_recharge_records_account_id").using("btree", table.developer_account_id.asc().nullsLast().op("uuid_ops")),
	index("idx_developer_recharge_records_created_at").using("btree", table.created_at.desc().nullsFirst().op("timestamptz_ops")),
	index("idx_developer_recharge_records_payment_intent").using("btree", table.payment_intent.asc().nullsLast().op("text_ops")).where(sql`(payment_intent IS NOT NULL)`),
	index("idx_developer_recharge_records_payment_method").using("btree", table.payment_method.asc().nullsLast().op("text_ops")),
	index("idx_developer_recharge_records_status").using("btree", table.status.asc().nullsLast().op("text_ops")),
	index("idx_developer_recharge_records_user_id").using("btree", table.user_id.asc().nullsLast().op("text_ops")),
	foreignKey({
			columns: [table.developer_account_id],
			foreignColumns: [_deprecated_developer_accounts.id],
			name: "developer_recharge_records_developer_account_id_fkey"
		}).onDelete("cascade"),
	check("check_recharge_balance_consistency", sql`balance_after = (balance_before + amount)`),
	check("check_recharge_status", sql`(status)::text = ANY ((ARRAY['pending'::character varying, 'completed'::character varying, 'failed'::character varying])::text[])`),
]);

export const system_notifications = pgTable("system_notifications", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	title: varchar({ length: 255 }).notNull(),
	message: text().notNull(),
	type: varchar({ length: 20 }).notNull(),
	is_active: boolean().default(true),
	conditions: jsonb().default({}),
	created_by: varchar({ length: 255 }).notNull(),
	start_time: timestamp({ withTimezone: true, mode: 'string' }),
	end_time: timestamp({ withTimezone: true, mode: 'string' }),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).defaultNow(),
	updated_at: timestamp({ withTimezone: true, mode: 'string' }).defaultNow(),
}, (table) => [
	index("idx_notifications_active").using("btree", table.is_active.asc().nullsLast().op("bool_ops")),
	index("idx_notifications_conditions").using("gin", table.conditions.asc().nullsLast().op("jsonb_ops")),
	index("idx_notifications_time_range").using("btree", table.start_time.asc().nullsLast().op("timestamp_ops"), table.end_time.asc().nullsLast().op("timestamp_ops")),
	index("idx_notifications_type").using("btree", table.type.asc().nullsLast().op("text_ops")),
	check("system_notifications_type_check", sql`(type)::text = ANY ((ARRAY['info'::character varying, 'warning'::character varying, 'error'::character varying])::text[])`),
]);

export const recharge_promotion_claims = pgTable("recharge_promotion_claims", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	promotion_id: uuid().notNull(),
	user_id: varchar().notNull(),
	recharge_record_id: uuid(),
	original_amount: numeric({ precision: 10, scale:  2 }).notNull(),
	discount_amount: numeric({ precision: 10, scale:  2 }).notNull(),
	final_amount: numeric({ precision: 10, scale:  2 }).notNull(),
	claimed_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
	index("idx_recharge_promotion_claims_claimed_at").using("btree", table.claimed_at.desc().nullsFirst().op("timestamptz_ops")),
	index("idx_recharge_promotion_claims_promotion_id").using("btree", table.promotion_id.asc().nullsLast().op("uuid_ops")),
	index("idx_recharge_promotion_claims_user_id").using("btree", table.user_id.asc().nullsLast().op("text_ops")),
	foreignKey({
			columns: [table.promotion_id],
			foreignColumns: [recharge_promotions.id],
			name: "recharge_promotion_claims_promotion_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.recharge_record_id],
			foreignColumns: [developer_recharge_records.id],
			name: "recharge_promotion_claims_recharge_record_id_fkey"
		}).onDelete("set null"),
	check("check_claim_amounts", sql`final_amount = (original_amount - discount_amount)`),
	check("check_claim_discount_positive", sql`discount_amount >= (0)::numeric`),
]);

export const recharge_promotions = pgTable("recharge_promotions", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	name: varchar({ length: 100 }).notNull(),
	display_name: varchar({ length: 200 }).notNull(),
	description: text(),
	promotion_type: varchar({ length: 50 }).notNull(),
	discount_rate: numeric({ precision: 5, scale:  4 }),
	discount_amount: numeric({ precision: 10, scale:  2 }),
	max_discount: numeric({ precision: 10, scale:  2 }),
	min_amount: numeric({ precision: 10, scale:  2 }),
	is_active: boolean().default(true),
	valid_from: timestamp({ withTimezone: true, mode: 'string' }),
	valid_until: timestamp({ withTimezone: true, mode: 'string' }),
	metadata: jsonb(),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
	updated_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
	target_type: varchar({ length: 20 }).default('developer'),
}, (table) => [
	index("idx_recharge_promotions_active").using("btree", table.is_active.asc().nullsLast().op("bool_ops")),
	index("idx_recharge_promotions_name").using("btree", table.name.asc().nullsLast().op("text_ops")),
	index("idx_recharge_promotions_target_type").using("btree", table.target_type.asc().nullsLast().op("text_ops")),
	index("idx_recharge_promotions_type").using("btree", table.promotion_type.asc().nullsLast().op("text_ops")),
	index("idx_recharge_promotions_valid_period").using("btree", table.valid_from.asc().nullsLast().op("timestamptz_ops"), table.valid_until.asc().nullsLast().op("timestamptz_ops")),
	unique("recharge_promotions_name_key").on(table.name),
	check("check_discount_rate_range", sql`(discount_rate IS NULL) OR ((discount_rate > (0)::numeric) AND (discount_rate <= (1)::numeric))`),
	check("check_discount_amount_positive", sql`(discount_amount IS NULL) OR (discount_amount > (0)::numeric)`),
	check("check_max_discount_positive", sql`(max_discount IS NULL) OR (max_discount > (0)::numeric)`),
	check("check_min_amount_positive", sql`(min_amount IS NULL) OR (min_amount > (0)::numeric)`),
	check("check_promotion_type", sql`(promotion_type)::text = ANY ((ARRAY['first_recharge'::character varying, 'cumulative'::character varying, 'time_limited'::character varying, 'special'::character varying])::text[])`),
	check("recharge_promotions_target_type_check", sql`(target_type)::text = ANY ((ARRAY['developer'::character varying, 'player'::character varying, 'both'::character varying])::text[])`),
]);

export const player_recharge_records = pgTable("player_recharge_records", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	user_id: varchar().notNull(),
	amount: numeric({ precision: 10, scale:  2 }).notNull(),
	credits_granted: numeric({ precision: 10, scale:  2 }).notNull(),
	original_amount: numeric({ precision: 10, scale:  2 }),
	discount_amount: numeric({ precision: 10, scale:  2 }).default('0'),
	promotion_id: uuid(),
	payment_method: varchar({ length: 50 }).default('stripe'),
	payment_id: varchar({ length: 255 }),
	payment_intent: varchar({ length: 255 }),
	player_token: varchar({ length: 255 }),
	status: varchar({ length: 20 }).default('completed'),
	description: text(),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
	index("idx_player_recharge_records_created_at").using("btree", table.created_at.desc().nullsFirst().op("timestamptz_ops")),
	index("idx_player_recharge_records_payment_method").using("btree", table.payment_method.asc().nullsLast().op("text_ops")),
	index("idx_player_recharge_records_player_token").using("btree", table.player_token.asc().nullsLast().op("text_ops")),
	index("idx_player_recharge_records_promotion_id").using("btree", table.promotion_id.asc().nullsLast().op("uuid_ops")),
	index("idx_player_recharge_records_status").using("btree", table.status.asc().nullsLast().op("text_ops")),
	index("idx_player_recharge_records_user_id").using("btree", table.user_id.asc().nullsLast().op("text_ops")),
	foreignKey({
			columns: [table.promotion_id],
			foreignColumns: [recharge_promotions.id],
			name: "player_recharge_records_promotion_id_fkey"
		}).onDelete("set null"),
	check("check_player_recharge_amount_positive", sql`amount > (0)::numeric`),
	check("check_player_recharge_credits_positive", sql`credits_granted > (0)::numeric`),
	check("check_player_recharge_discount_non_negative", sql`discount_amount >= (0)::numeric`),
	check("check_player_recharge_status", sql`(status)::text = ANY ((ARRAY['pending'::character varying, 'completed'::character varying, 'failed'::character varying, 'refunded'::character varying])::text[])`),
]);

export const external_auth_authorizations = pgTable("external_auth_authorizations", {
	id: text().default(sql`(\'extauth-\'::text || (gen_random_uuid())::text)`).primaryKey().notNull(),
	user_uuid: text().notNull(),
	game_id: uuid().notNull(),
	code: text().notNull(),
	redirect_uri: text().notNull(),
	state: text(),
	code_challenge: text().notNull(),
	code_challenge_method: text().default('S256').notNull(),
	expires_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`(now() + '00:10:00'::interval)`).notNull(),
	used: boolean().default(false).notNull(),
	used_at: timestamp({ withTimezone: true, mode: 'string' }),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	scope: text().default('player:play'),
}, (table) => [
	index("idx_extauth_code").using("btree", table.code.asc().nullsLast().op("text_ops")).where(sql`(used = false)`),
	index("idx_extauth_expires").using("btree", table.expires_at.asc().nullsLast().op("timestamp_ops")).where(sql`(used = false)`),
	index("idx_extauth_used").using("btree", table.created_at.asc().nullsLast().op("timestamp_ops")).where(sql`(used = true)`),
	index("idx_extauth_user_game").using("btree", table.user_uuid.asc().nullsLast().op("uuid_ops"), table.game_id.asc().nullsLast().op("text_ops")),
	foreignKey({
			columns: [table.game_id],
			foreignColumns: [games.id],
			name: "fk_extauth_game"
		}).onDelete("cascade"),
	unique("external_auth_authorizations_code_key").on(table.code),
]);

export const generation_tasks = pgTable("generation_tasks", {
	id: text().primaryKey().notNull(),
	task_type: text().notNull(),
	game_id: uuid().notNull(),
	user_id: text().notNull(),
	token_id: text().notNull(),
	// Legacy anchor id. FK dropped (migration 0020); no longer written.
	template_id: uuid(),
	model_name: text().notNull(),
	provider: text().notNull(),
	input: jsonb().notNull(),
	output: jsonb(),
	status: text().default('queued').notNull(),
	progress: integer().default(0),
	provider_task_id: text(),
	error_code: text(),
	error_message: text(),
	cost_cny: numeric({ precision: 10, scale:  6 }).default('0'),
	cost_usd: numeric({ precision: 10, scale:  8 }).default('0'),
	credit_charged: numeric({ precision: 10, scale:  4 }).default('0'),
	billing_processed: boolean().default(false),
	poll_interval_seconds: integer().default(3),
	last_polled_at: timestamp({ withTimezone: true, mode: 'string' }),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).defaultNow(),
	updated_at: timestamp({ withTimezone: true, mode: 'string' }).defaultNow(),
	completed_at: timestamp({ withTimezone: true, mode: 'string' }),
	expires_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`(now() + '24:00:00'::interval)`),
}, (table) => [
	index("idx_gt_created_at").using("btree", table.created_at.desc().nullsFirst().op("timestamptz_ops")),
	index("idx_gt_game_type").using("btree", table.game_id.asc().nullsLast().op("text_ops"), table.task_type.asc().nullsLast().op("text_ops")),
	index("idx_gt_provider_task").using("btree", table.provider.asc().nullsLast().op("text_ops"), table.provider_task_id.asc().nullsLast().op("text_ops")),
	index("idx_gt_status_expires").using("btree", table.status.asc().nullsLast().op("text_ops"), table.expires_at.asc().nullsLast().op("timestamptz_ops")).where(sql`(status = ANY (ARRAY['queued'::text, 'running'::text]))`),
	index("idx_gt_user_type_status").using("btree", table.user_id.asc().nullsLast().op("text_ops"), table.task_type.asc().nullsLast().op("text_ops"), table.status.asc().nullsLast().op("text_ops")),
	foreignKey({
			columns: [table.game_id],
			foreignColumns: [games.id],
			name: "fk_gt_game"
		}).onDelete("cascade"),
	check("generation_tasks_status_check", sql`status = ANY (ARRAY['queued'::text, 'running'::text, 'success'::text, 'failed'::text, 'banned'::text, 'expired'::text, 'cancelled'::text])`),
	check("generation_tasks_progress_check", sql`(progress >= 0) AND (progress <= 100)`),
]);

export const users = pgTable("users", {
	clerk_user_id: varchar({ length: 255 }).primaryKey().notNull(),
	role: varchar({ length: 50 }),
	preferred_engine: varchar({ length: 50 }),
	source: varchar({ length: 50 }),
	// Identity mirrored from Clerk (user.created/updated webhook + backfill). Nullable:
	// older rows pre-date the sync, and Clerk users may lack one of these.
	email: varchar({ length: 255 }),
	name: varchar({ length: 255 }),
	phone: varchar({ length: 50 }),
	last_synced_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
	updated_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
	index("idx_users_role").using("btree", table.role.asc().nullsLast().op("text_ops")),
	index("idx_users_created_at").using("btree", table.created_at.desc().nullsFirst().op("timestamptz_ops")),
	index("idx_users_preferred_engine").using("btree", table.preferred_engine.asc().nullsLast().op("text_ops")),
	index("idx_users_source").using("btree", table.source.asc().nullsLast().op("text_ops")),
	index("idx_users_email").using("btree", table.email.asc().nullsLast().op("text_ops")).where(sql`(email IS NOT NULL)`),
]);

// ---------------------------------------------------------------------------
// Clerk organizations mirror. `owner_id` on games/titles/etc. is "user_xxx"
// (individual) or "org_xxx" (organization); these two tables give the org form
// a local record (name/slug/members) synced from Clerk via the webhook +
// backfill. Used for org-level features (e.g. BYOK key ownership + admin perms).
// ---------------------------------------------------------------------------
export const organizations = pgTable("organizations", {
	clerk_org_id: varchar({ length: 255 }).primaryKey().notNull(),
	name: varchar({ length: 255 }),
	slug: varchar({ length: 255 }),
	image_url: text(),
	created_by: varchar({ length: 255 }), // Clerk user id of the org creator
	last_synced_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
	updated_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
	index("idx_organizations_slug").using("btree", table.slug.asc().nullsLast().op("text_ops")),
	index("idx_organizations_created_at").using("btree", table.created_at.desc().nullsFirst().op("timestamptz_ops")),
]);

export const organization_members = pgTable("organization_members", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	clerk_org_id: varchar({ length: 255 }).notNull(),
	clerk_user_id: varchar({ length: 255 }).notNull(),
	// Clerk org role, e.g. "org:admin" | "org:member". Drives BYOK write permission.
	role: varchar({ length: 100 }),
	last_synced_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
	updated_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
	unique("organization_members_org_user_key").on(table.clerk_org_id, table.clerk_user_id),
	index("idx_org_members_org").using("btree", table.clerk_org_id.asc().nullsLast().op("text_ops")),
	index("idx_org_members_user").using("btree", table.clerk_user_id.asc().nullsLast().op("text_ops")),
]);

// ---------------------------------------------------------------------------
// BYOK: studio-owned (per owner_id) encrypted provider keys. When a request's
// game.owner_id has an active key for the model's official first-party provider,
// the runtime serves that model with the studio's key instead of our platform
// pool. Owner scope = games.owner_id (user_xxx OR org_xxx). Keys are AES-GCM
// encrypted (encryptApiKey), same crypto as provider_keys. NOT in Edge Config.
// ---------------------------------------------------------------------------
export const studio_provider_keys = pgTable("studio_provider_keys", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	owner_id: text().notNull(),                 // games.owner_id scope (user_xxx | org_xxx)
	provider: varchar({ length: 100 }).notNull(), // catalog provider id of the official binding (google | openai | anthropic | ...)
	encrypted_api_key: text().notNull(),
	is_active: boolean().default(true).notNull(),
	expires_at: timestamp({ withTimezone: true, mode: 'string' }), // optional studio-set expiry; null = never
	created_by: varchar({ length: 255 }).notNull(), // Clerk user who set the key (audit)
	created_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updated_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	// At most one ACTIVE key per (owner, provider); inactive history rows may coexist.
	uniqueIndex("uq_studio_provider_keys_owner_provider_active")
		.using("btree", table.owner_id.asc().nullsLast().op("text_ops"), table.provider.asc().nullsLast().op("text_ops"))
		.where(sql`is_active = true`),
	index("idx_studio_provider_keys_owner_provider_active")
		.using("btree", table.owner_id.asc().nullsLast().op("text_ops"), table.provider.asc().nullsLast().op("text_ops"))
		.where(sql`is_active = true`),
]);

export const titles = pgTable("titles", {
	id: text().primaryKey().notNull(),
	name: varchar({ length: 255 }).notNull(),
	description: text(),
	owner_id: text().notNull(),
	created_by: text().notNull(),
	default_billing_to: varchar({ length: 20 }).default('player'),
	default_billing_mode: varchar({ length: 50 }).default('on_demand'),
	default_enable_input_moderation: boolean().default(false),
	default_input_moderation_strategy: varchar({ length: 10 }).default('error'),
	default_enable_output_moderation: boolean().default(false),
	default_output_moderation_strategy: varchar({ length: 10 }).default('error'),
	icon: varchar({ length: 255 }),
	icon_url: text(),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).defaultNow(),
	updated_at: timestamp({ withTimezone: true, mode: 'string' }).defaultNow(),
	deleted_at: timestamp({ withTimezone: true, mode: 'string' }),
}, (table) => [
	index("idx_titles_created_at").using("btree", table.created_at.desc().nullsFirst().op("timestamptz_ops")).where(sql`(deleted_at IS NULL)`),
	index("idx_titles_created_by").using("btree", table.created_by.asc().nullsLast().op("text_ops")).where(sql`(deleted_at IS NULL)`),
	index("idx_titles_name").using("btree", table.name.asc().nullsLast().op("text_ops")).where(sql`(deleted_at IS NULL)`),
	index("idx_titles_owner_id").using("btree", table.owner_id.asc().nullsLast().op("text_ops")).where(sql`(deleted_at IS NULL)`),
]);

export const tts_voices = pgTable("tts_voices", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	voice_id: text().notNull(),
	name: varchar({ length: 120 }).notNull(),
	description: text(),
	source: varchar({ length: 20 }).default('design').notNull(),
	design_prompt: text(),
	base_model: text().default('minimax-speech-2.8-turbo').notNull(),
	default_settings: jsonb(),
	preview_text: text(),
	preview_audio_hex: text(),
	preview_audio_format: varchar({ length: 20 }).default('mp3'),
	owner_title_id: text().notNull(),
	owner_id: text().notNull(),
	created_by: text().notNull(),
	status: varchar({ length: 20 }).default('active').notNull(),
	activated_at: timestamp({ withTimezone: true, mode: 'string' }),
	activation_error: text(),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updated_at: timestamp({ withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	deleted_at: timestamp({ withTimezone: true, mode: 'string' }),
}, (table) => [
	uniqueIndex("idx_tts_voices_voice_id").using("btree", table.voice_id.asc().nullsLast()),
	uniqueIndex("idx_tts_voices_title_name_active").using("btree", table.owner_title_id.asc().nullsLast(), table.name.asc().nullsLast()).where(sql`(status = 'active')`),
	index("idx_tts_voices_owner_status").using("btree", table.owner_id.asc().nullsLast(), table.status.asc().nullsLast()),
	index("idx_tts_voices_title_status").using("btree", table.owner_title_id.asc().nullsLast(), table.status.asc().nullsLast()),
	foreignKey({
		columns: [table.owner_title_id],
		foreignColumns: [titles.id],
		name: "tts_voices_owner_title_id_fkey",
	}).onDelete("cascade"),
	check("tts_voices_source_check", sql`source IN ('design', 'clone')`),
	check("tts_voices_status_check", sql`status IN ('active', 'deleted', 'pending_activation')`),
]);

export const tts_voice_links = pgTable("tts_voice_links", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	tts_voice_id: uuid().notNull(),
	owner_title_id: text().notNull(),
	owner_id: text().notNull(),
	created_by: text().notNull(),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	deleted_at: timestamp({ withTimezone: true, mode: 'string' }),
}, (table) => [
	uniqueIndex("idx_tts_voice_links_title_voice_active").using("btree", table.owner_title_id.asc().nullsLast(), table.tts_voice_id.asc().nullsLast()).where(sql`(deleted_at IS NULL)`),
	index("idx_tts_voice_links_owner_title").using("btree", table.owner_id.asc().nullsLast(), table.owner_title_id.asc().nullsLast()).where(sql`(deleted_at IS NULL)`),
	index("idx_tts_voice_links_voice").using("btree", table.tts_voice_id.asc().nullsLast()).where(sql`(deleted_at IS NULL)`),
	foreignKey({
		columns: [table.tts_voice_id],
		foreignColumns: [tts_voices.id],
		name: "tts_voice_links_tts_voice_id_fkey",
	}).onDelete("cascade"),
	foreignKey({
		columns: [table.owner_title_id],
		foreignColumns: [titles.id],
		name: "tts_voice_links_owner_title_id_fkey",
	}).onDelete("cascade"),
]);

export const channel_player_wallets = pgTable("channel_player_wallets", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	game_id: uuid().notNull(),
	user_id: varchar({ length: 255 }).notNull(),
	balance_usd: numeric({ precision: 16, scale:  8 }).default('0.00000000').notNull(),
	total_recharged_usd: numeric({ precision: 16, scale:  8 }).default('0.00000000').notNull(),
	total_consumed_usd: numeric({ precision: 16, scale:  8 }).default('0.00000000').notNull(),
	is_active: boolean().default(true).notNull(),
	max_overdraft_usd: numeric({ precision: 16, scale: 8 }).default('0.00000000').notNull(),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
	updated_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
	index("idx_channel_wallets_active").using("btree", table.is_active.asc().nullsLast().op("bool_ops")),
	index("idx_channel_wallets_game_id").using("btree", table.game_id.asc().nullsLast().op("uuid_ops")),
	index("idx_channel_wallets_user_id").using("btree", table.user_id.asc().nullsLast().op("text_ops")),
	foreignKey({
			columns: [table.game_id],
			foreignColumns: [games.id],
			name: "channel_player_wallets_game_id_fkey"
		}).onDelete("cascade"),
	unique("unique_channel_wallet_game_user").on(table.game_id, table.user_id),
]);

export const channel_wallet_transactions = pgTable("channel_wallet_transactions", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	wallet_id: uuid().notNull(),
	game_id: uuid().notNull(),
	user_id: varchar({ length: 255 }).notNull(),
	transaction_type: varchar({ length: 50 }).notNull(),
	amount_usd: numeric({ precision: 16, scale:  8 }).notNull(),
	balance_before_usd: numeric({ precision: 16, scale:  8 }).notNull(),
	balance_after_usd: numeric({ precision: 16, scale:  8 }).notNull(),
	model_usage_id: uuid(),
	steam_transaction_id: uuid(),
	model_name: text(),
	provider: text(),
	prompt_tokens: integer(),
	completion_tokens: integer(),
	total_tokens: integer(),
	description: text(),
	reference_id: varchar({ length: 255 }),
	metadata: jsonb(),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
	index("idx_channel_wallet_txn_created_at").using("btree", table.created_at.desc().nullsFirst().op("timestamptz_ops")),
	index("idx_channel_wallet_txn_game_id").using("btree", table.game_id.asc().nullsLast().op("uuid_ops")),
	index("idx_channel_wallet_txn_reference").using("btree", table.reference_id.asc().nullsLast().op("text_ops")),
	index("idx_channel_wallet_txn_type").using("btree", table.transaction_type.asc().nullsLast().op("text_ops")),
	index("idx_channel_wallet_txn_user_id").using("btree", table.user_id.asc().nullsLast().op("text_ops")),
	index("idx_channel_wallet_txn_wallet_id").using("btree", table.wallet_id.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.wallet_id],
			foreignColumns: [channel_player_wallets.id],
			name: "channel_wallet_transactions_wallet_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.game_id],
			foreignColumns: [games.id],
			name: "channel_wallet_transactions_game_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.model_usage_id],
			foreignColumns: [model_usage.id],
			name: "channel_wallet_transactions_model_usage_id_fkey"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.steam_transaction_id],
			foreignColumns: [steam_transactions.id],
			name: "fk_channel_wallet_txn_steam_txn"
		}).onDelete("set null"),
]);

export const game_currency_configs = pgTable("game_currency_configs", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	game_id: uuid().notNull(),
	usd_to_display_rate: numeric({ precision: 16, scale:  8 }).default('100').notNull(),
	welcome_bonus_enabled: boolean().default(false),
	welcome_bonus_usd: numeric({ precision: 16, scale: 8 }).default('0'),
	daily_bonus_enabled: boolean().default(false),
	daily_bonus_usd: numeric({ precision: 16, scale: 8 }).default('0'),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
	updated_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
	index("idx_game_currency_configs_game_id").using("btree", table.game_id.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.game_id],
			foreignColumns: [games.id],
			name: "game_currency_configs_game_id_fkey"
		}).onDelete("cascade"),
	unique("game_currency_configs_game_id_key").on(table.game_id),
]);

export const player_game_bonuses = pgTable("player_game_bonuses", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	user_id: varchar({ length: 255 }).notNull(),
	game_id: uuid().notNull(),
	welcome_bonus_granted_at: timestamp({ withTimezone: true, mode: 'string' }),
	welcome_bonus_usd: numeric({ precision: 16, scale: 8 }),
	last_daily_bonus_at: date({ mode: 'string' }),
	daily_bonus_usd: numeric({ precision: 16, scale: 8 }),
	wallet_type: varchar({ length: 20 }).notNull(),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
	updated_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
	index("idx_player_game_bonuses_user_game").using("btree", table.user_id.asc().nullsLast().op("text_ops"), table.game_id.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.game_id],
			foreignColumns: [games.id],
			name: "player_game_bonuses_game_id_fkey"
		}).onDelete("cascade"),
	unique("player_game_bonuses_user_id_game_id_key").on(table.user_id, table.game_id),
]);

export const steam_transactions = pgTable("steam_transactions", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	game_id: uuid().notNull(),
	// Store as string to avoid BigInt serialization issues
	steam_order_id: varchar({ length: 50 }).notNull(),
	// Store as string to avoid BigInt serialization issues
	steam_trans_id: varchar({ length: 50 }),
	steam_id: varchar({ length: 50 }).notNull(),
	user_id: varchar({ length: 255 }),
	amount_cents: integer().notNull(),
	currency: varchar({ length: 10 }).notNull(),
	status: varchar({ length: 30 }).default('pending').notNull(),
	credited_usd: numeric({ precision: 16, scale:  8 }),
	credited_currency: numeric({ precision: 16, scale:  8 }),
	display_amount: numeric({ precision: 16, scale:  2 }),
	owner_wallet_charged_usd: numeric({ precision: 16, scale:  8 }),
	initiated_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
	authorized_at: timestamp({ withTimezone: true, mode: 'string' }),
	finalized_at: timestamp({ withTimezone: true, mode: 'string' }),
	refunded_at: timestamp({ withTimezone: true, mode: 'string' }),
	items: jsonb(),
	error_message: text(),
	is_sandbox: boolean().default(false).notNull(),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
	updated_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
	index("idx_steam_txn_created_at").using("btree", table.created_at.desc().nullsFirst().op("timestamptz_ops")),
	index("idx_steam_txn_finalized_at").using("btree", table.finalized_at.desc().nullsFirst().op("timestamptz_ops")),
	index("idx_steam_txn_game_id").using("btree", table.game_id.asc().nullsLast().op("uuid_ops")),
	index("idx_steam_txn_status").using("btree", table.status.asc().nullsLast().op("text_ops")),
	index("idx_steam_txn_steam_id").using("btree", table.steam_id.asc().nullsLast().op("text_ops")),
	index("idx_steam_txn_user_id").using("btree", table.user_id.asc().nullsLast().op("text_ops")),
	foreignKey({
			columns: [table.game_id],
			foreignColumns: [games.id],
			name: "steam_transactions_game_id_fkey"
		}).onDelete("cascade"),
	unique("steam_transactions_steam_order_id_key").on(table.steam_order_id),
]);

export const iap_products = pgTable("iap_products", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	game_id: uuid().notNull(),
	sku: varchar({ length: 150 }).notNull(),
	name: varchar({ length: 255 }).notNull(),
	description: text(),
	price_usd: numeric({ precision: 10, scale:  2 }).notNull(),
	credits_amount: numeric({ precision: 16, scale:  8 }).notNull(),
	display_amount: numeric({ precision: 16, scale:  2 }).notNull(),
	platform_product_id: varchar({ length: 255 }),
	is_active: boolean().default(true).notNull(),
	sort_order: integer().default(0).notNull(),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
	updated_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
	recharge_rate: numeric({ precision: 5, scale:  4 }).default('0.65').notNull(),
}, (table) => [
	index("idx_iap_products_active").using("btree", table.is_active.asc().nullsLast().op("bool_ops")),
	index("idx_iap_products_game_id").using("btree", table.game_id.asc().nullsLast().op("uuid_ops")),
	index("idx_iap_products_sort").using("btree", table.game_id.asc().nullsLast().op("int4_ops"), table.sort_order.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.game_id],
			foreignColumns: [games.id],
			name: "iap_products_game_id_fkey"
		}).onDelete("cascade"),
	unique("unique_iap_product_game_sku").on(table.game_id, table.sku),
]);

// `platform_model_templates` was DROPPED in migration 0021 (Workstream B3).
// It was a Stage-5 FK anchor with no business data; the code-defined catalog in
// `packages/db/src/model-catalog/` is the source of truth and template ids are
// derived as uuidv5(code) by `projectBinding`. The model_usage/generation_tasks
// FKs that kept it alive were dropped in 0020.

export const platform_failover_config = pgTable("platform_failover_config", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	config_key: varchar({ length: 100 }).notNull(),
	config_value: jsonb().notNull(),
	description: text(),
	updated_at: timestamp({ withTimezone: true, mode: 'string' }).defaultNow(),
	updated_by: varchar({ length: 100 }),
}, (table) => [
	unique("platform_failover_config_config_key_key").on(table.config_key),
]);

export const failover_events = pgTable("failover_events", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	request_id: varchar({ length: 100 }).notNull(),
	game_id: uuid(),
	original_model: varchar({ length: 255 }).notNull(),
	actual_model: varchar({ length: 255 }).notNull(),
	model_type: varchar({ length: 50 }).notNull(),
	event_type: varchar({ length: 50 }).notNull(),
	failed_providers: jsonb().default([]),
	error_category: varchar({ length: 50 }),
	success: boolean().notNull(),
	total_attempts: integer().default(1).notNull(),
	total_latency_ms: integer(),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).defaultNow(),
}, (table) => [
	index("idx_failover_events_failures").using("btree", table.created_at.desc().nullsFirst().op("timestamptz_ops")).where(sql`(success = false)`),
	index("idx_failover_events_game_time").using("btree", table.game_id.asc().nullsLast().op("uuid_ops"), table.created_at.desc().nullsFirst().op("timestamptz_ops")),
	index("idx_failover_events_model_time").using("btree", table.original_model.asc().nullsLast().op("text_ops"), table.created_at.desc().nullsFirst().op("timestamptz_ops")),
	index("idx_failover_events_model_type").using("btree", table.model_type.asc().nullsLast().op("text_ops"), table.created_at.desc().nullsFirst().op("timestamptz_ops")),
	index("idx_failover_events_success").using("btree", table.success.asc().nullsLast().op("bool_ops"), table.created_at.desc().nullsFirst().op("timestamptz_ops")),
	index("idx_failover_events_type_time").using("btree", table.event_type.asc().nullsLast().op("text_ops"), table.created_at.desc().nullsFirst().op("timestamptz_ops")),
	foreignKey({
			columns: [table.game_id],
			foreignColumns: [games.id],
			name: "failover_events_game_id_fkey"
		}),
	check("failover_events_model_type_check", sql`(model_type)::text = ANY ((ARRAY['text'::character varying, 'image'::character varying, 'transcription'::character varying, 'tts'::character varying, '3d'::character varying])::text[])`),
	check("failover_events_event_type_check", sql`(event_type)::text = ANY ((ARRAY['provider_failover'::character varying, 'model_circuit_open'::character varying, 'global_last_resort'::character varying, 'all_failed'::character varying])::text[])`),
]);

// Stage 5: the per-model unlock paywall (title_model_unlocks /
// pending_model_unlocks) was dropped by migration 0013. The feature never
// shipped end-to-end and the tables had FKs into the now-deleted
// model_provider_groups. Definitions are removed here so Drizzle no longer
// pretends they exist.

// ==================== Registered Clients ====================

export const registered_clients = pgTable("registered_clients", {
	id: uuid().defaultRandom().primaryKey().notNull(),

	// 基本信息
	client_id: varchar({ length: 255 }).unique().notNull(),  // 如 'playmimi', 'agentland-space'
	client_name: varchar({ length: 255 }).notNull(),          // 显示名称
	client_secret_hash: text(),                                // bcrypt 哈希，auto-consent 必须有

	// 行为控制
	auto_consent: boolean().default(false).notNull(),          // 是否允许跳过用户确认

	// 权限控制
	allowed_scopes: text().array().default(sql`ARRAY['player:play']::text[]`),
	allowed_game_ids: uuid().array(),                          // null = 所有游戏

	// 状态
	is_active: boolean().default(true).notNull(),

	// 元数据
	created_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
	updated_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`),
	notes: text(),
}, (table) => [
	index("idx_registered_clients_client_id").using("btree", table.client_id),
]);

// ============================================================================
// Studio user favorites (NEW, 2026-04 forward compat)
// ----------------------------------------------------------------------------
// user_model_favorites — user-starred models (global per-user, independent of Channel).
//
// Forward-compat: this table is additive — existing external callsites are unaffected.
// Only read/written by the dashboard `(studio)/ai` route.
// ============================================================================

export const user_model_favorites = pgTable("user_model_favorites", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	user_id: varchar({ length: 255 }).notNull(),
	model_name: varchar({ length: 255 }).notNull(),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	uniqueIndex("uq_user_model_favorites_user_model").using("btree", table.user_id.asc().nullsLast().op("text_ops"), table.model_name.asc().nullsLast().op("text_ops")),
	index("idx_user_model_favorites_user").using("btree", table.user_id.asc().nullsLast().op("text_ops")),
]);

// ============================================================================
// Model display knobs (NEW, Stage 0 of catalog migration)
// ----------------------------------------------------------------------------
// model_display — admin-editable marketing/UX knobs for the code-defined model
// catalog. `code` is the catalog identifier (modelName for scope='model',
// binding code for scope='binding'). No FK: the catalog lives in code, not DB.
// CHECK constraint (scope IN ('model','binding')) is enforced in the SQL
// migration only — Drizzle does not model column-level CHECK.
// ============================================================================

export const model_display = pgTable("model_display", {
	code: text().primaryKey().notNull(),
	scope: text().notNull(),
	is_recommended: boolean().default(false).notNull(),
	display_order: integer().default(0).notNull(),
	badge_text: text(),
	description_override: text(),
	icon_override: text(),
	updated_at: timestamp({ withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updated_by: text(),
});

// ============================================================================
// game_members — per-game collaboration + role
// ----------------------------------------------------------------------------
// Each row grants a user a role on a single game. Replaces the prior coarse
// "same org → see all org games, owners-only via game.user_id" model.
// `game_role` is enforced by SQL CHECK constraint; Drizzle does not model
// column-level CHECK so we omit the type-level enum.
// Org admins are implicitly elevated (handled in dashboard's
// game-permissions.ts), so admins do not need rows here to manage games.
// FK to games is ON DELETE CASCADE: deleting a game cleans up memberships.
// ============================================================================

export const game_members = pgTable("game_members", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	game_id: uuid().notNull(),
	user_id: text().notNull(),         // Clerk user_xxx
	game_role: text().notNull(),       // 'owner' | 'editor' | 'viewer' (SQL CHECK)
	invited_by: text().notNull(),
	invited_at: timestamp({ withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	foreignKey({
		columns: [table.game_id],
		foreignColumns: [games.id],
		name: "game_members_game_id_fkey",
	}).onDelete("cascade"),
	unique("game_members_unique").on(table.game_id, table.user_id),
	index("idx_game_members_user_id").using("btree", table.user_id.asc().nullsLast().op("text_ops")),
	index("idx_game_members_game_id").using("btree", table.game_id.asc().nullsLast().op("uuid_ops")),
]);


// ============================================================================
// provider_metadata — operator-facing metadata for the Edge Config
// `provider_keys` item. Edge Config stores opaque ciphertext arrays; this
// table holds the human-readable label + per-index key names. See
// migration 0017 for column docs.
// ============================================================================

export const provider_metadata = pgTable("provider_metadata", {
	provider_id: text().primaryKey().notNull(),
	label: text(),
	key_names: jsonb().notNull().default([]),
	created_at: timestamp({ withTimezone: true, mode: 'string' }).notNull().default(sql`NOW()`),
	updated_at: timestamp({ withTimezone: true, mode: 'string' }).notNull().default(sql`NOW()`),
});
