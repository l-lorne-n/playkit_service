/**
 * Database module - Re-export from @playkit/db for backward compatibility
 *
 * This file maintains backward compatibility with the old @/lib/database imports
 * by re-exporting all necessary functions from the shared @playkit/db package.
 */

// Re-export all functions used by Dashboard from @playkit/db
export {
  // Game management
  getGameById,
  getGamesByOwner,
  createGameWithTitle,
  updateGame,
  deleteGame,

  // Logging
  createLog,

  // Developer account management
  createDeveloperAccount,
  getDeveloperAccount,
  getDeveloperRecords,

  // Admin actions
  createAdminAction,

  // Credits and transactions
  getUserCredits,
  getCreditTransactions,

  // User management
  ensureUser,
  getUserPreferredEngine,
  setUserPreferredEngine,
  updateUserPreferences,

  // Survey
  getSurveyStatus,
  completeSurvey,
  markSurveySkipped,

  // Roles
  syncUserRoleToCache,

  // Invitation codes
  useInvitationCode,
  getUserInvitationHistory,

  // Tokens
  getDeveloperTokensByGameAndUser,
  getGameTokens,
  createDeveloperToken,
  regenerateToken,
  updateTokenName,
  deleteToken,
  revokeTokensByCreator,

  // Gifts
  getAvailableGiftsForUser,
  getUserGiftClaims,
  claimGiftForUser,
} from "@playkit/db"