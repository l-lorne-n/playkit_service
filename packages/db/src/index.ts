// Database module unified entry point
// Export all type definitions
export * from "./types"

// Export Drizzle ORM database instance
export { db } from "./drizzle"

// Routing-table runtime cache invalidator (admin actions call this after
// writing Redis overrides so the next request rebuilds L1/L2).
export { invalidateRoutingTable } from "./routing-table"

// Export schema and relations
export * from "./schema/schema"
export * from "./schema/relations"

// Export database utility functions and constants
export { DEFAULT_CREDITS, DAILY_REFRESH_CREDITS, generateUUID, generateGiftCode, generateApiKeyPlaceholder } from "./operations/utils"

// Export user credits functions
export {
  getUserCredits,
  deductUserCredits,
  addUserCredits,
  refreshMonthlyCredits,
  refreshDailyCredits,
  checkUserCredits,
} from "./operations/credits"

// Export transaction functions
export {
  createCreditTransaction,
  getCreditTransactions,
  getCreditTransactionsByType,
} from "./operations/transactions"

// Export gift code functions
export {
  createGiftCode,
  redeemGiftCode,
  getGiftCodes,
  getGiftCodeById,
  getGiftCodeRedemptions,
  deactivateGiftCode,
  updateGiftCode,
  reactivateGiftCode,
} from "./operations/gift-codes"

// Export admin functions
export {
  createAdminAction,
  getAdminActions,
  getAdminStats,
} from "./operations/admin"

// Export channel type definitions
export {
  DISTRIBUTION_CHANNELS,
  CHANNEL_INFO,
  isValidChannel,
  isKnownChannel,
  getChannelInfo,
  getAvailableChannels,
  hasParentChannel,
  getParentChannel,
  isSteamChannel,
  getSteamChannels,
  getChildChannelTypes,
  type DistributionChannel,
  type AllDistributionChannel,
  type ChannelInfo,
} from "./operations/channel-types"

// Export title management functions
export {
  createTitle,
  getTitlesByOwner,
  getTitlesWithGamesByOwner,
  getTitleById,
  getTitleWithGames,
  updateTitle,
  deleteTitle,
  getGamesByTitle,
  getGameByTitleAndChannel,
  titleHasChannel,
  getUsedChannels,
  isTitleOwner,
  transferTitleOwnership,
  type TitleWithGames,
} from "./operations/titles"

// Export TTS custom voice functions
export {
  DEFAULT_TTS_VOICE_BASE_MODEL,
  createTtsVoiceLink,
  createTtsVoice,
  getTtsVoiceById,
  getTtsVoiceLinkById,
  getTtsVoiceByVoiceId,
  listActiveTtsVoiceIdsByOwner,
  listActiveTtsVoicesByOwner,
  listTtsVoicesByTitle,
  setTtsVoiceStatus,
  softDeleteTtsVoiceLink,
  softDeleteTtsVoice,
  ttsVoiceLinkExists,
  ttsVoiceNameExists,
  updateTtsVoice,
  type CreateTtsVoiceLinkInput,
  type CreateTtsVoiceInput,
  type TtsVoiceDefaultSettings,
  type UpdateTtsVoiceInput,
} from "./operations/tts-voices"

// Export game management functions
export {
  createGame,
  updateGame,
  updateGameBranding,
  updateGameDiscountRate,
  updateGameSteamConfig,
  deleteGame,
  suspendGame,
  unsuspendGame,
  hostGame,
  unhostGame,
  enableGameSteamAuth,
  disableGameSteamAuth,
  getGames,
  getAllGames,
  getGame,
  getGameById,
  isGameDeveloper,
  transferGameOwner,
  getGameTransfers,
  getSystemConfig,
  getGamesByOwner,
  createGameWithTitle,
  createChannelVersion,
  syncGameConfig,
  disableConfigSync,
  isGameOwner,
  getGameWithTitle,
  validateGameShortName,
  checkGameShortNameAvailability,
  getGameSteamConfig,
} from "./operations/games"

// Per-game collaboration (migration 0014)
export {
  getGameMembership,
  getGameMembershipsByUser,
  listGameMembers,
  addGameMember,
  updateGameMemberRole,
  removeGameMember,
  countGameMembersByRole,
  getGamesByMember,
  getTitlesWithAccessibleGames,
  getDeveloperAccessibleGames,
  canRequestDeveloperToken,
  DEVELOPER_TOKEN_ELIGIBLE_ROLES,
} from "./operations/game-members"

// Export platform model functions
// Stage 5: create/update/delete/test/toggle helpers are retired (admin model
// management moved to PR + Redis overrides). getPlatformModelTemplates /
// getPlatformModelTemplateById / getModelsWithProvidersForAdmin are also
// gone — the catalog is the source of truth and the runtime shape comes
// from routing-table.
export {
  getActivePlatformModelTemplates,
  getActiveTemplates,
  getActiveTemplateByModel,
  getRecommendedTemplates,
  resolvePlatformTemplateApiKey,
  extractPriceFields,
  buildPriceUpdateFields,
} from "./operations/platform-models"

// Export model reroutes functions
export {
  createReroute,
  getReroutes,
  getRerouteById,
  getActiveRerouteForModel,
  updateReroute,
  deleteReroute,
  toggleRerouteStatus,
  getRerouteStats,
  checkRerouteLoop,
  resolveModelWithLoopDetection,
  getDefaultModelMappings,
} from "./operations/model-reroutes"

// Export token management functions
export {
  createDeveloperToken,
  createDeveloperTokenWithExpiry,
  createGlobalDeveloperToken,
  createPlayerToken,
  createGlobalPlayerToken,
  getTokenById,
  getTokenOwnerId,
  updateTokenLastUsed,
  getUserDeveloperTokens,
  getDeveloperTokensByGameAndUser,
  getGameTokens,
  ensureDefaultDeveloperToken,
  DEFAULT_DEV_KEY_NAME,
  getTokensByOwner,
  getDeveloperTokensByOwner,
  updateTokenName,
  updateTokenNameByOwner,
  deleteToken,
  deleteTokenByOwner,
  regenerateToken,
  regenerateTokenByOwner,
  revokeDeveloperTokens,
  revokeTokensByCreator,
} from "./operations/tokens"

// Export payment functions
export {
  recordStripePayment,
  updateStripePayment,
  getStripePaymentBySessionId,
  getStripePaymentsByUser,
} from "./operations/payments"

// Export log functions
export {
  createLog,
  getLogs,
  getLogsCount,
  getLogsByBilledTo,
} from "./operations/logs"

// 系统事件（非员工平台事件）
export {
  recordSystemEvent,
  getSystemEvents,
  type SystemEvent,
} from "./operations/system-events"

// Export role management functions
export {
  syncUserRole,
  getUsersByRole,
  getAllRoleUsers,
  getRoleStats,
  getAllUsersWithRoles,
} from "./operations/roles"

// Export developer billing functions
export {
  ensureDeveloperAccount,
  getDeveloperAccount,
  rechargeDeveloperAccount,
  chargeDeveloperAccount,
  getDeveloperRecords,
  getDeveloperRecordsByGame,
  getDeveloperRechargeRecords,
  createDeveloperAccount,
  getGiftType,
  getAvailableGiftsForUser,
  claimGiftForUser,
  getUserGiftClaims,
  getAvailablePromotionsForUser,
  calculatePromotionDiscount,
  recordPromotionClaim,
} from "./operations/developer-billing"

// Export player nickname functions
export {
  validateNickname,
  getGamePlayerNickname,
  setGamePlayerNickname,
  deleteGamePlayerNickname,
  getAllPlayerNicknames,
  getPlayerGamesWithNames,
} from "./operations/player-nicknames"

// Export SDK version management functions
export {
  buildDownloadUrl,
  DEFAULT_CHANNEL,
  SDK_CHANNELS,
  getAllSDKVersions,
  getPublishedVersionsByPlatform,
  getLatestVersionByChannel,
  getLatestPublishedVersion,
  getAllChannelLatestVersions,
  getVersionByNumber,
  getSDKVersionById,
  createSDKVersion,
  updateSDKVersion,
  publishSDKVersion,
  deprecateSDKVersion,
  republishSDKVersion,
  setRecommendedVersion,
  unsetRecommendedVersion,
  deleteSDKVersion,
  getVersionOrFallback,
} from "./operations/sdk-versions"

// Export user management functions
export {
  createUserFromMigration,
  createUsersFromMigration,
  ensureUser,
  upsertUserIdentity,
  deleteUserMirror,
  getUserByClerkId,
  updateUserPreferences,
  setUserPreferredEngine,
  getUserPreferredEngine,
  userExists,
  getUserStats,
  getAllWalletUserIds,
  getPendingUserIds,
} from "./operations/users"

// Export BYOK (studio-owned provider key) functions
export {
  getStudioProviderKey,
  invalidateStudioProviderKey,
  listStudioProviderKeys,
  setStudioProviderKey,
  disableStudioProviderKey,
  type StudioKeyRow,
  type SetStudioProviderKeyInput,
} from "./studio-provider-keys"

// Export survey response functions
export {
  getSurveyStatus,
  getSurveyResponse,
  saveSurveyResponse,
  markSurveySkipped,
  completeSurvey,
  getSurveyStats,
  getSurveyFieldStats,
} from "./operations/survey-responses"

// Export unified wallet functions
export {
  ensureWallet,
  getWallet,
  checkBalance,
  rechargeWallet,
  chargeWallet,
  getTransactions,
  getRechargeRecords,
  getConsumptionRecords,
  adjustBalance,
  updateMaxOverdraft,
  setWalletActive,
  getWalletStats,
  refreshDailyCredits as refreshWalletDailyCredits,
  // Overdraft functions and constants
  getAllowedOverdraft,
  isChargeWithinOverdraftLimit,
  PLAYER_MAX_OVERDRAFT_USD,
  DEFAULT_DEVELOPER_OVERDRAFT_USD,
  // Exchange rate constants
  USD_TO_CNY_DISPLAY_RATE,
  CNY_TO_USD_RATE,
  CREDITS_TO_CNY_RATE,
  CREDITS_TO_USD_RATE,
  DAILY_GIFT_USD,
  DAILY_GIFT_THRESHOLD,
  // API response formatting
  walletToApiResponse,
  transactionToApiResponse,
  formatBalanceForDisplay,
  formatUsd,
  formatUsdWithCny,
  usdToCnyDisplay,
  // Type exports
  type UnifiedWallet,
  type UnifiedTransaction,
  type TransactionType,
  type RechargeOptions,
  type ChargeOptions,
  type ChargeResult,
  type WalletApiResponse,
  type TransactionApiResponse,
} from "./operations/unified-wallet"

// Export channel player wallet functions
export {
  ensureChannelWallet,
  getChannelWallet,
  getChannelWalletBalance,
  checkChannelBalance,
  rechargeChannelWallet,
  chargeChannelWallet,
  handleChannelRefund,
  getChannelTransactions,
  adjustChannelBalance,
  setChannelWalletActive,
  // Type exports
  type ChannelWallet,
  type ChannelWalletTransaction,
  type ChannelTransactionType,
  type ChannelChargeOptions,
  type ChannelRechargeOptions,
  type ChannelChargeResult,
} from "./operations/channel-wallet"

// Export game currency config functions
export {
  getGameCurrencyConfig,
  ensureGameCurrencyConfig,
  updateGameCurrencyConfig,
  deleteGameCurrencyConfig,
  usdToDisplayAmount,
  displayAmountToUsd,
  calculateDisplayAmountForPurchase,
  usdToDisplayAmountSync,
  displayAmountToUsdSync,
  DEFAULT_USD_TO_DISPLAY_RATE,
  STANDALONE_DISPLAY_RATE,
  // Type exports
  type GameCurrencyConfig,
  type UpdateCurrencyConfigInput,
} from "./operations/game-currency"

// Export IAP product functions
export {
  getIapProducts,
  getIapProduct,
  getIapProductBySku,
  createIapProduct,
  updateIapProduct,
  deleteIapProduct,
  updateIapProductsOrder,
  toggleIapProductActive,
  recalculateIapProductAmounts,
  validateSku,
  // Type exports
  type IapProduct,
  type CreateIapProductInput,
  type UpdateIapProductInput,
} from "./operations/iap-products"

// Export Steam transaction functions
export {
  createSteamTransaction,
  getSteamTransaction,
  getSteamTransactionByOrderId,
  updateSteamTransaction,
  updateSteamTransactionStatus,
  getPendingSteamTransactions,
  getFinalizedSteamTransactions,
  getSteamTransactionsBySteamId,
  // Type exports
  type SteamTransaction,
  type SteamTxnStatus,
  type CreateSteamTransactionInput,
  type UpdateSteamTransactionInput,
} from "./operations/steam-transactions"

// Export model groups functions
export * from "./operations/model-groups"

// Export failover events functions
export * from "./operations/failover-events"

// Export global failover functions
export * from "./operations/global-failover"

// Export Edge-Config-backed provider key pool helpers
export {
  loadProviderKeys,
  pickProviderKey,
  selectKeyForProvider,
  markProviderKeyFailed,
  invalidateProviderKeyCache,
} from "./provider-keys"
export type {
  DecryptedProviderKeys,
  DecryptedProviderEntry,
  EncryptedProviderKeys,
  ProviderEntry,
} from "./provider-keys"

// Re-export the AES-GCM encrypt/decrypt helpers for the admin paths
// (admin /keys page encrypts plaintext before PATCHing Edge Config, and
// decrypts a stored key to run a live test against the provider).
export { encryptApiKey, decryptApiKey } from "./encryption"

// DB-side metadata for the Edge Config provider_keys item (label + key names)
export {
  appendKeyName,
  createProviderMetadata,
  deleteProviderMetadata,
  getProviderMetadata,
  listProviderMetadata,
  removeKeyNameAt,
  setKeyNameAt,
  setProviderLabel,
} from "./operations/provider-metadata"
export type { ProviderMetadata } from "./operations/provider-metadata"

// Export model usage functions
export * from "./operations/model-usage"

// Export model requests functions
export * from "./operations/model-requests"

// Export notifications functions
export * from "./operations/notifications"

// Export player billing functions
export * from "./operations/player-billing"

// Export refresh tokens functions
export * from "./operations/refresh-tokens"

// Export support system functions
export * from "./operations/support-system"

// Export generation tasks functions
export * from "./operations/generation-tasks"

// Export exclusive balance functions
export * from "./operations/exclusive-balance"

// Export game bonus functions
export * from "./operations/game-bonus"

// Export token channels functions
export * from "./operations/token-channels"

// Export token config functions
export * from "./operations/token-config"

// Stripe webhook 入账处理（充值入账的唯一可信路径，含幂等抢占）
export * from "./operations/stripe-webhook"

// Export token balance functions
export * from "./operations/token-balance"

// Export organization functions
export * from "./operations/organizations"

// Export registered clients functions (admin management)
export * from "./operations/registered-clients"

// Export user model favorites (Studio AI)
export * from "./operations/channel-default-models"

// Export custom types utilities
export {
  toNumericString,
  NUMERIC_PRECISION,
} from "./schema/custom-types"
