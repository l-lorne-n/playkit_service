import { relations } from "drizzle-orm/relations";
import { games, credit_transactions, developer_logs, tokens, game_player_nicknames, game_transfers, refresh_tokens, gift_codes, gift_code_redemptions, device_auth_sessions, _deprecated_developer_accounts, developer_records, model_usage, developer_gift_types, developer_gift_claims, unified_wallet, unified_transactions, platform_model_templates, tickets, ticket_replies, invitation_codes, invitation_code_uses, ticket_categories, ticket_category_maintainers, ticket_status_history, ticket_subscriptions, ticket_attachments, developer_recharge_records, recharge_promotions, recharge_promotion_claims, player_recharge_records, external_auth_authorizations, generation_tasks, channel_player_wallets, channel_wallet_transactions, steam_transactions, game_currency_configs, iap_products, model_provider_groups, failover_events } from "./schema";

export const credit_transactionsRelations = relations(credit_transactions, ({one}) => ({
	game: one(games, {
		fields: [credit_transactions.game_id],
		references: [games.id]
	}),
}));

export const gamesRelations = relations(games, ({many}) => ({
	credit_transactions: many(credit_transactions),
	developer_logs: many(developer_logs),
	tokens: many(tokens),
	game_player_nicknames: many(game_player_nicknames),
	game_transfers: many(game_transfers),
	device_auth_sessions: many(device_auth_sessions),
	developer_records: many(developer_records),
	unified_transactions: many(unified_transactions),
	model_usages: many(model_usage),
	external_auth_authorizations: many(external_auth_authorizations),
	generation_tasks: many(generation_tasks),
	channel_player_wallets: many(channel_player_wallets),
	channel_wallet_transactions: many(channel_wallet_transactions),
	game_currency_configs: many(game_currency_configs),
	steam_transactions: many(steam_transactions),
	iap_products: many(iap_products),
	failover_events: many(failover_events),
}));

export const developer_logsRelations = relations(developer_logs, ({one}) => ({
	game: one(games, {
		fields: [developer_logs.game_id],
		references: [games.id]
	}),
}));

export const tokensRelations = relations(tokens, ({one, many}) => ({
	game: one(games, {
		fields: [tokens.game_id],
		references: [games.id]
	}),
	refresh_tokens: many(refresh_tokens),
}));

export const game_player_nicknamesRelations = relations(game_player_nicknames, ({one}) => ({
	game: one(games, {
		fields: [game_player_nicknames.game_id],
		references: [games.id]
	}),
}));

export const game_transfersRelations = relations(game_transfers, ({one}) => ({
	game: one(games, {
		fields: [game_transfers.game_id],
		references: [games.id]
	}),
}));

export const refresh_tokensRelations = relations(refresh_tokens, ({one}) => ({
	token: one(tokens, {
		fields: [refresh_tokens.access_token_id],
		references: [tokens.id]
	}),
}));

export const gift_code_redemptionsRelations = relations(gift_code_redemptions, ({one}) => ({
	gift_code: one(gift_codes, {
		fields: [gift_code_redemptions.gift_code_id],
		references: [gift_codes.id]
	}),
}));

export const gift_codesRelations = relations(gift_codes, ({many}) => ({
	gift_code_redemptions: many(gift_code_redemptions),
}));

export const device_auth_sessionsRelations = relations(device_auth_sessions, ({one}) => ({
	game: one(games, {
		fields: [device_auth_sessions.game_id],
		references: [games.id]
	}),
}));

export const developer_recordsRelations = relations(developer_records, ({one}) => ({
	_deprecated_developer_account: one(_deprecated_developer_accounts, {
		fields: [developer_records.developer_account_id],
		references: [_deprecated_developer_accounts.id]
	}),
	game: one(games, {
		fields: [developer_records.game_id],
		references: [games.id]
	}),
	model_usage: one(model_usage, {
		fields: [developer_records.model_usage_id],
		references: [model_usage.id]
	}),
}));

export const _deprecated_developer_accountsRelations = relations(_deprecated_developer_accounts, ({many}) => ({
	developer_records: many(developer_records),
	developer_recharge_records: many(developer_recharge_records),
}));

export const model_usageRelations = relations(model_usage, ({one, many}) => ({
	developer_records: many(developer_records),
	unified_transactions: many(unified_transactions),
	platform_model_template: one(platform_model_templates, {
		fields: [model_usage.template_id],
		references: [platform_model_templates.id]
	}),
	game: one(games, {
		fields: [model_usage.game_id],
		references: [games.id]
	}),
	channel_wallet_transactions: many(channel_wallet_transactions),
}));

export const developer_gift_claimsRelations = relations(developer_gift_claims, ({one}) => ({
	developer_gift_type: one(developer_gift_types, {
		fields: [developer_gift_claims.gift_type_id],
		references: [developer_gift_types.id]
	}),
}));

export const developer_gift_typesRelations = relations(developer_gift_types, ({many}) => ({
	developer_gift_claims: many(developer_gift_claims),
}));

export const unified_transactionsRelations = relations(unified_transactions, ({one}) => ({
	unified_wallet: one(unified_wallet, {
		fields: [unified_transactions.wallet_id],
		references: [unified_wallet.id]
	}),
	game: one(games, {
		fields: [unified_transactions.game_id],
		references: [games.id]
	}),
	model_usage: one(model_usage, {
		fields: [unified_transactions.model_usage_id],
		references: [model_usage.id]
	}),
}));

export const unified_walletRelations = relations(unified_wallet, ({many}) => ({
	unified_transactions: many(unified_transactions),
}));

export const platform_model_templatesRelations = relations(platform_model_templates, ({one, many}) => ({
	model_usages: many(model_usage),
	generation_tasks: many(generation_tasks),
	model_provider_groups: many(model_provider_groups, {
		relationName: "model_provider_groups_fallback_template_id_platform_model_templates_id"
	}),
	model_provider_group: one(model_provider_groups, {
		fields: [platform_model_templates.group_id],
		references: [model_provider_groups.id],
		relationName: "platform_model_templates_group_id_model_provider_groups_id"
	}),
}));

export const ticket_repliesRelations = relations(ticket_replies, ({one, many}) => ({
	ticket: one(tickets, {
		fields: [ticket_replies.ticket_id],
		references: [tickets.id]
	}),
	ticket_attachments: many(ticket_attachments),
}));

export const ticketsRelations = relations(tickets, ({one, many}) => ({
	ticket_replies: many(ticket_replies),
	ticket_category: one(ticket_categories, {
		fields: [tickets.category_id],
		references: [ticket_categories.id]
	}),
	ticket_status_histories: many(ticket_status_history),
	ticket_subscriptions: many(ticket_subscriptions),
	ticket_attachments: many(ticket_attachments),
}));

export const invitation_code_usesRelations = relations(invitation_code_uses, ({one}) => ({
	invitation_code: one(invitation_codes, {
		fields: [invitation_code_uses.invitation_code_id],
		references: [invitation_codes.id]
	}),
}));

export const invitation_codesRelations = relations(invitation_codes, ({many}) => ({
	invitation_code_uses: many(invitation_code_uses),
}));

export const ticket_category_maintainersRelations = relations(ticket_category_maintainers, ({one}) => ({
	ticket_category: one(ticket_categories, {
		fields: [ticket_category_maintainers.category_id],
		references: [ticket_categories.id]
	}),
}));

export const ticket_categoriesRelations = relations(ticket_categories, ({many}) => ({
	ticket_category_maintainers: many(ticket_category_maintainers),
	tickets: many(tickets),
}));

export const ticket_status_historyRelations = relations(ticket_status_history, ({one}) => ({
	ticket: one(tickets, {
		fields: [ticket_status_history.ticket_id],
		references: [tickets.id]
	}),
}));

export const ticket_subscriptionsRelations = relations(ticket_subscriptions, ({one}) => ({
	ticket: one(tickets, {
		fields: [ticket_subscriptions.ticket_id],
		references: [tickets.id]
	}),
}));

export const ticket_attachmentsRelations = relations(ticket_attachments, ({one}) => ({
	ticket: one(tickets, {
		fields: [ticket_attachments.ticket_id],
		references: [tickets.id]
	}),
	ticket_reply: one(ticket_replies, {
		fields: [ticket_attachments.reply_id],
		references: [ticket_replies.id]
	}),
}));

export const developer_recharge_recordsRelations = relations(developer_recharge_records, ({one, many}) => ({
	_deprecated_developer_account: one(_deprecated_developer_accounts, {
		fields: [developer_recharge_records.developer_account_id],
		references: [_deprecated_developer_accounts.id]
	}),
	recharge_promotion_claims: many(recharge_promotion_claims),
}));

export const recharge_promotion_claimsRelations = relations(recharge_promotion_claims, ({one}) => ({
	recharge_promotion: one(recharge_promotions, {
		fields: [recharge_promotion_claims.promotion_id],
		references: [recharge_promotions.id]
	}),
	developer_recharge_record: one(developer_recharge_records, {
		fields: [recharge_promotion_claims.recharge_record_id],
		references: [developer_recharge_records.id]
	}),
}));

export const recharge_promotionsRelations = relations(recharge_promotions, ({many}) => ({
	recharge_promotion_claims: many(recharge_promotion_claims),
	player_recharge_records: many(player_recharge_records),
}));

export const player_recharge_recordsRelations = relations(player_recharge_records, ({one}) => ({
	recharge_promotion: one(recharge_promotions, {
		fields: [player_recharge_records.promotion_id],
		references: [recharge_promotions.id]
	}),
}));

export const external_auth_authorizationsRelations = relations(external_auth_authorizations, ({one}) => ({
	game: one(games, {
		fields: [external_auth_authorizations.game_id],
		references: [games.id]
	}),
}));

export const generation_tasksRelations = relations(generation_tasks, ({one}) => ({
	platform_model_template: one(platform_model_templates, {
		fields: [generation_tasks.template_id],
		references: [platform_model_templates.id]
	}),
	game: one(games, {
		fields: [generation_tasks.game_id],
		references: [games.id]
	}),
}));

export const channel_player_walletsRelations = relations(channel_player_wallets, ({one, many}) => ({
	game: one(games, {
		fields: [channel_player_wallets.game_id],
		references: [games.id]
	}),
	channel_wallet_transactions: many(channel_wallet_transactions),
}));

export const channel_wallet_transactionsRelations = relations(channel_wallet_transactions, ({one}) => ({
	channel_player_wallet: one(channel_player_wallets, {
		fields: [channel_wallet_transactions.wallet_id],
		references: [channel_player_wallets.id]
	}),
	game: one(games, {
		fields: [channel_wallet_transactions.game_id],
		references: [games.id]
	}),
	model_usage: one(model_usage, {
		fields: [channel_wallet_transactions.model_usage_id],
		references: [model_usage.id]
	}),
	steam_transaction: one(steam_transactions, {
		fields: [channel_wallet_transactions.steam_transaction_id],
		references: [steam_transactions.id]
	}),
}));

export const steam_transactionsRelations = relations(steam_transactions, ({one, many}) => ({
	channel_wallet_transactions: many(channel_wallet_transactions),
	game: one(games, {
		fields: [steam_transactions.game_id],
		references: [games.id]
	}),
}));

export const game_currency_configsRelations = relations(game_currency_configs, ({one}) => ({
	game: one(games, {
		fields: [game_currency_configs.game_id],
		references: [games.id]
	}),
}));

export const iap_productsRelations = relations(iap_products, ({one}) => ({
	game: one(games, {
		fields: [iap_products.game_id],
		references: [games.id]
	}),
}));

export const model_provider_groupsRelations = relations(model_provider_groups, ({one, many}) => ({
	platform_model_template: one(platform_model_templates, {
		fields: [model_provider_groups.fallback_template_id],
		references: [platform_model_templates.id],
		relationName: "model_provider_groups_fallback_template_id_platform_model_templates_id"
	}),
	platform_model_templates: many(platform_model_templates, {
		relationName: "platform_model_templates_group_id_model_provider_groups_id"
	}),
}));

export const failover_eventsRelations = relations(failover_events, ({one}) => ({
	game: one(games, {
		fields: [failover_events.game_id],
		references: [games.id]
	}),
}));