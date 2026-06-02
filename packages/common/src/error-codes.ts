
export const ERROR_CODES = {
  // Authentication errors
  INVALID_TOKEN: "INVALID_TOKEN",
  TOKEN_EXPIRED: "TOKEN_EXPIRED",
  UNAUTHORIZED: "UNAUTHORIZED",
  AUTH_MISSING_HEADER: "AUTH_MISSING_HEADER",
  AUTH_INVALID_TOKEN: "AUTH_INVALID_TOKEN",
  AUTH_TOKEN_GAME_MISMATCH: "AUTH_TOKEN_GAME_MISMATCH",
  AUTH_UNAUTHORIZED: "AUTH_UNAUTHORIZED",
  ENDPOINT_READ_ONLY: "ENDPOINT_READ_ONLY",

  // Game errors
  INVALID_GAME_ID: "INVALID_GAME_ID",
  INVALID_GAME_ID_DEV_TOKEN: "INVALID_GAME_ID_DEV_TOKEN",
  GAME_NOT_FOUND: "GAME_NOT_FOUND",
  GAME_ACCESS_DENIED: "GAME_ACCESS_DENIED",
  GAME_SUSPENDED: "GAME_SUSPENDED", // New error code for suspended games
  GAME_HOSTED: "GAME_HOSTED", // New error code for hosted games
  PLAYER_AI_ACCESS_BLOCKED: "PLAYER_AI_ACCESS_BLOCKED",
  // Endpoint errors
  ENDPOINT_NOT_FOUND: "ENDPOINT_NOT_FOUND",
  ENDPOINT_SUSPENDED: "ENDPOINT_SUSPENDED",
  ENDPOINT_ERROR: "ENDPOINT_ERROR",

  // Provider errors
  PROVIDER_ERROR: "PROVIDER_ERROR",
  PROVIDER_RATE_LIMIT: "PROVIDER_RATE_LIMIT",
  PROVIDER_PAYMENT_REQUIRED: "PROVIDER_PAYMENT_REQUIRED",
  PROVIDER_UNAVAILABLE: "PROVIDER_UNAVAILABLE",
  PROVIDER_AUTH_ERROR: "PROVIDER_AUTH_ERROR",

  // Gateway errors
  GATEWAY_AUTH_FAILED: "GATEWAY_AUTH_FAILED",
  GATEWAY_MODEL_NOT_FOUND: "GATEWAY_MODEL_NOT_FOUND",
  GATEWAY_RATE_LIMITED: "GATEWAY_RATE_LIMITED",
  // Request errors
  INVALID_REQUEST: "INVALID_REQUEST",
  MISSING_PARAMETERS: "MISSING_PARAMETERS",
  VALIDATION_ERROR: "VALIDATION_ERROR",
  MISSING_MODEL_PARAM: "MISSING_MODEL_PARAM",
  MODEL_NOT_FOUND: "MODEL_NOT_FOUND",
  MODEL_NOT_AVAILABLE: "MODEL_NOT_AVAILABLE",
  MISSING_PARAMS: "MISSING_PARAMS",
  INCOMPATIBLE_PARAMETERS: "INCOMPATIBLE_PARAMETERS",
  DUPLICATE_MODEL_NAME: "DUPLICATE_MODEL_NAME",
  INVALID_REQUEST_BODY:"INVALID_REQUEST_BODY",
  INVALID_MESSAGES_SHAPE: "INVALID_MESSAGES_SHAPE",
  EMPTY_MESSAGES: "EMPTY_MESSAGES",
  // Credit errors
  PLAYER_INSUFFICIENT_CREDIT: "PLAYER_INSUFFICIENT_CREDIT",

  // System errors
  INTERNAL_ERROR: "INTERNAL_ERROR",
  INTERNAL_SERVER_AND_PROVIDER_ERROR: "INTERNAL_SERVER_AND_PROVIDER_ERROR",
  DATABASE_ERROR: "DATABASE_ERROR",
  NETWORK_ERROR: "NETWORK_ERROR",
  INSUFFICIENT_CREDITS: "INSUFFICIENT_CREDITS",
  INVALID_ENDPOINT: "INVALID_ENDPOINT",
  TIMEOUT_REACHED: "TIMEOUT_REACHED",
  MODEL_RESOLUTION_LOOP: "MODEL_RESOLUTION_LOOP",
  CONFIGURATION_ERROR: "CONFIGURATION_ERROR",

  // Image generation errors
  INVALID_SIZE_FORMAT: "INVALID_SIZE_FORMAT",
  INVALID_SIZE_VALUE: "INVALID_SIZE_VALUE",
  SIZE_EXCEEDS_LIMIT: "SIZE_EXCEEDS_LIMIT",
  SIZE_NOT_MULTIPLE: "SIZE_NOT_MULTIPLE",
  SIZE_NOT_ALLOWED: "SIZE_NOT_ALLOWED",
  IMAGE_INPUT_NOT_SUPPORTED: "IMAGE_INPUT_NOT_SUPPORTED",
  TOO_MANY_INPUT_IMAGES: "TOO_MANY_INPUT_IMAGES",
  AUDIO_INPUT_NOT_SUPPORTED: "AUDIO_INPUT_NOT_SUPPORTED",
  TOO_MANY_INPUT_AUDIOS: "TOO_MANY_INPUT_AUDIOS",

  // Speech / TTS errors
  INVALID_VOICE_ID: "INVALID_VOICE_ID",
  SUBTITLE_NOT_SUPPORTED: "SUBTITLE_NOT_SUPPORTED",
  INVALID_OUTPUT_FORMAT: "INVALID_OUTPUT_FORMAT",
  VOICE_MIX_CONFLICT: "VOICE_MIX_CONFLICT",
  INVALID_VOICE_MIX: "INVALID_VOICE_MIX",
  INVALID_AUDIO_TAG: "INVALID_AUDIO_TAG",
  INTERJECTIONS_NOT_SUPPORTED: "INTERJECTIONS_NOT_SUPPORTED",

  // Content moderation errors
  MODERATION_FLAGGED: "MODERATION_FLAGGED",
  OUTPUT_MODERATION_FLAGGED: "OUTPUT_MODERATION_FLAGGED",
  MODERATION_SERVICE_UNAVAILABLE: "MODERATION_SERVICE_UNAVAILABLE",

  // User errors
  USER_NOT_FOUND: "USER_NOT_FOUND",
  FAILED_TO_FETCH_USER_INFO: "FAILED_TO_FETCH_USER_INFO",
  FAILED_TO_GET_USER_ROLE: "FAILED_TO_GET_USER_ROLE",
  FAILED_TO_GET_USER_CREDITS: "FAILED_TO_GET_USER_CREDITS",
  FAILED_TO_FETCH_CREDIT_TRANSACTIONS: "FAILED_TO_FETCH_CREDIT_TRANSACTIONS",

  // Game errors (additional)
  GAME_NAME_REQUIRED: "GAME_NAME_REQUIRED",
  DEVELOPER_ROLE_REQUIRED: "DEVELOPER_ROLE_REQUIRED",
  FAILED_TO_CREATE_GAME: "FAILED_TO_CREATE_GAME",
  FAILED_TO_FETCH_GAMES: "FAILED_TO_FETCH_GAMES",
  FAILED_TO_DELETE_GAME: "FAILED_TO_DELETE_GAME",
  FAILED_TO_UPDATE_GAME: "FAILED_TO_UPDATE_GAME",
  CANNOT_TRANSFER_GAME_TO_SAME_USER: "CANNOT_TRANSFER_GAME_TO_SAME_USER",
  FAILED_TO_TRANSFER_GAME: "FAILED_TO_TRANSFER_GAME",

  // Token errors
  TOKEN_NAME_REQUIRED: "TOKEN_NAME_REQUIRED",
  FAILED_TO_CREATE_TOKEN: "FAILED_TO_CREATE_TOKEN",
  FAILED_TO_GET_TOKENS: "FAILED_TO_GET_TOKENS",
  TOKEN_ALREADY_EXISTS: "TOKEN_ALREADY_EXISTS",
  TOKEN_LIMIT_REACHED: "TOKEN_LIMIT_REACHED",
  TOKEN_SPENDING_LIMIT_REACHED: "TOKEN_SPENDING_LIMIT_REACHED",

  // Support ticket errors
  TICKET_NOT_FOUND: "TICKET_NOT_FOUND",
  ACCESS_DENIED: "ACCESS_DENIED",
  FAILED_TO_CREATE_TICKET: "FAILED_TO_CREATE_TICKET",
  FAILED_TO_UPDATE_TICKET: "FAILED_TO_UPDATE_TICKET",

  // Invitation code errors
  INVITATION_CODE_REQUIRED: "INVITATION_CODE_REQUIRED",
  INVITATION_CODE_VALIDATION_ERROR: "INVITATION_CODE_VALIDATION_ERROR",
  INVITATION_CODE_USE_ERROR: "INVITATION_CODE_USE_ERROR",
  LOGIN_REQUIRED_FOR_INVITATION: "LOGIN_REQUIRED_FOR_INVITATION",
  INVITATION_NOT_FOUND: "INVITATION_NOT_FOUND",
  INVITATION_ALREADY_USED: "INVITATION_ALREADY_USED",
  INVALID_INVITATION_ROLE: "INVALID_INVITATION_ROLE",
  EMAIL_ALREADY_INVITED: "EMAIL_ALREADY_INVITED",
  INVALID_EMAIL: "INVALID_EMAIL",
  FAILED_TO_CREATE_INVITATION: "FAILED_TO_CREATE_INVITATION",
  FAILED_TO_REVOKE_INVITATION: "FAILED_TO_REVOKE_INVITATION",
  FAILED_TO_FETCH_INVITATION_HISTORY: "FAILED_TO_FETCH_INVITATION_HISTORY",
  FAILED_TO_FETCH_INVITATION_CODES: "FAILED_TO_FETCH_INVITATION_CODES",
  FAILED_TO_CREATE_INVITATION_CODE: "FAILED_TO_CREATE_INVITATION_CODE",
  INVALID_CONTACT_TYPE: "INVALID_CONTACT_TYPE",

  // Player errors
  FAILED_TO_GET_PLAYER_CREDITS: "FAILED_TO_GET_PLAYER_CREDITS",
  FAILED_TO_FETCH_RECHARGE_RECORDS: "FAILED_TO_FETCH_RECHARGE_RECORDS",
  FAILED_TO_FETCH_PROMOTIONS: "FAILED_TO_FETCH_PROMOTIONS",
  INVALID_PACKAGE: "INVALID_PACKAGE",
  INVALID_AMOUNT: "INVALID_AMOUNT",
  GIFT_CODE_REQUIRED: "GIFT_CODE_REQUIRED",

  // Stripe/Payment errors
  WEBHOOK_NO_SIGNATURE: "WEBHOOK_NO_SIGNATURE",
  WEBHOOK_SECRET_NOT_CONFIGURED: "WEBHOOK_SECRET_NOT_CONFIGURED",
  WEBHOOK_INVALID_SIGNATURE: "WEBHOOK_INVALID_SIGNATURE",
  WEBHOOK_PROCESSING_FAILED: "WEBHOOK_PROCESSING_FAILED",
  INVALID_CUSTOM_AMOUNT: "INVALID_CUSTOM_AMOUNT",

  // Admin errors
  PERMISSION_DENIED: "PERMISSION_DENIED",
  FAILED_TO_FETCH_ADMIN_ACTIONS: "FAILED_TO_FETCH_ADMIN_ACTIONS",
  FAILED_TO_FETCH_USERS: "FAILED_TO_FETCH_USERS",
  FAILED_TO_SET_ROLE: "FAILED_TO_SET_ROLE",
  FAILED_TO_MODIFY_CREDITS: "FAILED_TO_MODIFY_CREDITS",
  FAILED_TO_FETCH_CREDITS: "FAILED_TO_FETCH_CREDITS",
  FAILED_TO_BAN_USER: "FAILED_TO_BAN_USER",
  FAILED_TO_UNBAN_USER: "FAILED_TO_UNBAN_USER",
  USER_ALREADY_BANNED: "USER_ALREADY_BANNED",
  USER_NOT_BANNED: "USER_NOT_BANNED",
  CANNOT_BAN_HIGHER_ROLE: "CANNOT_BAN_HIGHER_ROLE",
  CANNOT_UNBAN_HIGHER_ROLE: "CANNOT_UNBAN_HIGHER_ROLE",
  INVALID_ROLE: "INVALID_ROLE",
  ONLY_CREATOR_CAN_SET_CREATOR: "ONLY_CREATOR_CAN_SET_CREATOR",
  ONLY_CREATOR_CAN_MODIFY_CREATOR: "ONLY_CREATOR_CAN_MODIFY_CREATOR",
  ONLY_CREATOR_CAN_SET_SUPERADMIN: "ONLY_CREATOR_CAN_SET_SUPERADMIN",
  ONLY_CREATOR_CAN_MODIFY_SUPERADMIN: "ONLY_CREATOR_CAN_MODIFY_SUPERADMIN",
  ADMIN_CANNOT_DOWNGRADE_ADMIN: "ADMIN_CANNOT_DOWNGRADE_ADMIN",
  SUPERADMIN_CANNOT_MODIFY_CREATOR: "SUPERADMIN_CANNOT_MODIFY_CREATOR",
  CANNOT_PROMOTE_SELF_TO_CREATOR: "CANNOT_PROMOTE_SELF_TO_CREATOR",
  ONLY_CREATOR_CAN_INVITE_ADMIN: "ONLY_CREATOR_CAN_INVITE_ADMIN",
  ONLY_CREATOR_CAN_SYNC_ROLES: "ONLY_CREATOR_CAN_SYNC_ROLES",
  SYNC_FAILED: "SYNC_FAILED",
  SYNC_PARAMS_REQUIRED: "SYNC_PARAMS_REQUIRED",
  SEARCH_QUERY_REQUIRED: "SEARCH_QUERY_REQUIRED",
  SEARCH_SERVICE_UNAVAILABLE: "SEARCH_SERVICE_UNAVAILABLE",
  FAILED_TO_SEARCH_USERS: "FAILED_TO_SEARCH_USERS",
  FAILED_TO_FETCH_ROLE_STATS: "FAILED_TO_FETCH_ROLE_STATS",
  FAILED_TO_BATCH_FETCH_USERS: "FAILED_TO_BATCH_FETCH_USERS",
  MAX_BATCH_SIZE_EXCEEDED: "MAX_BATCH_SIZE_EXCEEDED",
  USER_IDS_REQUIRED: "USER_IDS_REQUIRED",
  USER_ID_REQUIRED: "USER_ID_REQUIRED",
  INVALID_CREDITS_AMOUNT: "INVALID_CREDITS_AMOUNT",
  INVALID_OPERATION_TYPE: "INVALID_OPERATION_TYPE",
  AMOUNT_MUST_BE_POSITIVE: "AMOUNT_MUST_BE_POSITIVE",
  MAINTAINER_REQUIRED: "MAINTAINER_REQUIRED",

  // Developer account errors
  FAILED_TO_UPDATE_DEVELOPER_STATUS: "FAILED_TO_UPDATE_DEVELOPER_STATUS",
  DEVELOPER_UPGRADE_LOGIN_REQUIRED: "DEVELOPER_UPGRADE_LOGIN_REQUIRED",
  FAILED_TO_GET_USER_INFO: "FAILED_TO_GET_USER_INFO",

  // Notification errors
  NOTIFICATION_NOT_FOUND: "NOTIFICATION_NOT_FOUND",
  FAILED_TO_FETCH_NOTIFICATION: "FAILED_TO_FETCH_NOTIFICATION",
  FAILED_TO_UPDATE_NOTIFICATION: "FAILED_TO_UPDATE_NOTIFICATION",
  FAILED_TO_DELETE_NOTIFICATION: "FAILED_TO_DELETE_NOTIFICATION",

  // Model reroute errors
  REROUTE_NOT_FOUND: "REROUTE_NOT_FOUND",
  FAILED_TO_FETCH_REROUTES: "FAILED_TO_FETCH_REROUTES",
  FAILED_TO_CREATE_REROUTE: "FAILED_TO_CREATE_REROUTE",
  FAILED_TO_DELETE_REROUTE: "FAILED_TO_DELETE_REROUTE",

  // Model group errors
  GROUP_NOT_FOUND: "GROUP_NOT_FOUND",
  TEMPLATE_NOT_FOUND: "TEMPLATE_NOT_FOUND",

  // Key Vault errors
  KEY_NOT_FOUND: "KEY_NOT_FOUND",
  KEY_IN_USE: "KEY_IN_USE",
  KEY_DELETE_FAILED: "KEY_DELETE_FAILED",

  // Gift code errors
  GIFT_CODE_ID_REQUIRED: "GIFT_CODE_ID_REQUIRED",
  ACTIVATE_NOT_IMPLEMENTED: "ACTIVATE_NOT_IMPLEMENTED",
  CREDITS_MUST_BE_POSITIVE: "CREDITS_MUST_BE_POSITIVE",
  MAX_USES_MUST_BE_POSITIVE: "MAX_USES_MUST_BE_POSITIVE",
  GIFT_NAME_REQUIRED: "GIFT_NAME_REQUIRED",

  // Steam auth errors
  STEAM_TICKET_REQUIRED: "STEAM_TICKET_REQUIRED",
  GAME_ID_REQUIRED: "GAME_ID_REQUIRED",
  STEAM_AUTH_NOT_ENABLED: "STEAM_AUTH_NOT_ENABLED",
  INVALID_STEAM_CONFIG: "INVALID_STEAM_CONFIG",
  STEAM_GAME_NOT_OWNED: "STEAM_GAME_NOT_OWNED",

  // External API errors
  AUTHORIZATION_HEADER_REQUIRED: "AUTHORIZATION_HEADER_REQUIRED",
  INVALID_TOKEN_OR_SERVER_ERROR: "INVALID_TOKEN_OR_SERVER_ERROR",

  // Logs errors
  FAILED_TO_FETCH_LOGS: "FAILED_TO_FETCH_LOGS",

  // Cron errors
  CRON_UNAUTHORIZED: "CRON_UNAUTHORIZED",

  // Action errors
  ACTION_REQUIRED: "ACTION_REQUIRED",
  REASON_REQUIRED: "REASON_REQUIRED",
  INVALID_ACTION: "INVALID_ACTION",
  INVALID_DISCOUNT_RATE: "INVALID_DISCOUNT_RATE",

  // SDK version errors
  SDK_VERSION_NOT_FOUND: "SDK_VERSION_NOT_FOUND",
  SDK_VERSION_CONFLICT: "SDK_VERSION_CONFLICT",
  SDK_VERSION_ALREADY_PUBLISHED: "SDK_VERSION_ALREADY_PUBLISHED",
  SDK_VERSION_ALREADY_DEPRECATED: "SDK_VERSION_ALREADY_DEPRECATED",
  SDK_VERSION_NOT_DEPRECATED: "SDK_VERSION_NOT_DEPRECATED",
  FAILED_TO_CREATE_SDK_VERSION: "FAILED_TO_CREATE_SDK_VERSION",
  FAILED_TO_UPDATE_SDK_VERSION: "FAILED_TO_UPDATE_SDK_VERSION",
  FAILED_TO_DELETE_SDK_VERSION: "FAILED_TO_DELETE_SDK_VERSION",

  // Generation Task errors
  TASK_NOT_FOUND: "TASK_NOT_FOUND",
  TASK_ACCESS_DENIED: "TASK_ACCESS_DENIED",
  TASK_POLL_TOO_FAST: "TASK_POLL_TOO_FAST",
  TASK_ALREADY_COMPLETED: "TASK_ALREADY_COMPLETED",
  TASK_CREATION_FAILED: "TASK_CREATION_FAILED",

  // 3D Generation / Tripo errors (mapped from Tripo error codes)
  TRIPO_RATE_LIMIT: "TRIPO_RATE_LIMIT",                       // 2000
  TRIPO_TASK_NOT_FOUND: "TRIPO_TASK_NOT_FOUND",               // 2001
  TRIPO_UNSUPPORTED_TYPE: "TRIPO_UNSUPPORTED_TYPE",           // 2002
  TRIPO_CONTENT_POLICY: "TRIPO_CONTENT_POLICY",               // 2008
  TRIPO_INSUFFICIENT_CREDITS: "TRIPO_INSUFFICIENT_CREDITS",   // 2010
  TRIPO_VERSION_DEPRECATED: "TRIPO_VERSION_DEPRECATED",       // 2015
  TRIPO_MODEL_TOO_COMPLEX: "TRIPO_MODEL_TOO_COMPLEX",         // 2018

  // Input validation for 3D generation
  PROMPT_TOO_LONG: "PROMPT_TOO_LONG",
  NEGATIVE_PROMPT_TOO_LONG: "NEGATIVE_PROMPT_TOO_LONG",
  PROMPT_REQUIRED: "PROMPT_REQUIRED",
} as const

export type ErrorCode = keyof typeof ERROR_CODES

export interface ApiError {
  code: ErrorCode
  message: string
  details?: any
  statusCode?: number
}

export function createApiError(code: ErrorCode, message: string, statusCode = 500, details?: any): ApiError {
  return {
    code,
    message,
    statusCode,
    details,
  }
}

export function getErrorMessage(code: ErrorCode): string {
  const messages: Record<ErrorCode, string> = {
    [ERROR_CODES.INVALID_TOKEN]: "Invalid access token.无效的访问令牌。",
    [ERROR_CODES.TOKEN_EXPIRED]: "Access token expired.访问令牌已过期。",
    [ERROR_CODES.UNAUTHORIZED]: "Unauthorized access.未授权访问。",
    [ERROR_CODES.AUTH_MISSING_HEADER]: "Missing authentication header.缺少认证头。",
    [ERROR_CODES.AUTH_INVALID_TOKEN]: "Invalid authentication token.无效的认证令牌。",
    [ERROR_CODES.AUTH_TOKEN_GAME_MISMATCH]: "Authentication token does not match game.认证令牌与游戏不匹配。",
    [ERROR_CODES.AUTH_UNAUTHORIZED]: "Unauthorized access.未授权访问。",
    [ERROR_CODES.INVALID_GAME_ID]: "Invalid game ID format.无效的游戏ID格式。",
    [ERROR_CODES.INVALID_GAME_ID_DEV_TOKEN]: "Invalid game ID format. Did you use your developer token as game ID?.无效的游戏ID格式。您是不是把开发者密钥填到游戏ID上边儿了？",
    [ERROR_CODES.GAME_NOT_FOUND]: "Game not found.游戏不存在。",
    [ERROR_CODES.GAME_ACCESS_DENIED]: "Access to game denied.无权访问该游戏。",
    [ERROR_CODES.GAME_SUSPENDED]: "Game suspended.游戏已暂停。",
    [ERROR_CODES.PLAYER_AI_ACCESS_BLOCKED]: "Player tokens are not allowed to access AI endpoints for this game. Use a developer token instead.该游戏不允许玩家Token访问AI端点，请使用开发者Token。",
    [ERROR_CODES.GAME_HOSTED]: "Game is platform hosted.游戏已被平台托管。",
    [ERROR_CODES.ENDPOINT_NOT_FOUND]: "Model endpoint not found.模型端点不存在。",
    [ERROR_CODES.ENDPOINT_SUSPENDED]: "Model endpoint suspended.模型端点已暂停。",
    [ERROR_CODES.ENDPOINT_ERROR]: "Model endpoint error.模型端点错误。",
    [ERROR_CODES.PROVIDER_ERROR]: "AI provider error.AI提供商错误。",
    [ERROR_CODES.PROVIDER_RATE_LIMIT]: "AI provider rate limit.AI提供商频率限制。",
    [ERROR_CODES.PROVIDER_PAYMENT_REQUIRED]: "AI provider payment required.AI提供商需要付费。",
    [ERROR_CODES.PROVIDER_UNAVAILABLE]: "AI provider unavailable.AI提供商不可用。",
    [ERROR_CODES.PROVIDER_AUTH_ERROR]: "AI provider authentication failed.AI提供商认证失败。",
    [ERROR_CODES.CONFIGURATION_ERROR]: "Configuration error.配置错误。",
    [ERROR_CODES.INVALID_REQUEST]: "Invalid request.无效请求。",
    [ERROR_CODES.MISSING_PARAMETERS]: "Missing required parameters.缺少必需参数。",
    [ERROR_CODES.VALIDATION_ERROR]: "Parameter validation failed.参数验证失败。",
    [ERROR_CODES.MISSING_MODEL_PARAM]: "Missing model parameter.缺少模型参数。",
    [ERROR_CODES.MODEL_NOT_FOUND]: "Model not found.模型未找到。",
    [ERROR_CODES.MODEL_NOT_AVAILABLE]: "Model is not currently available.模型当前不可用。",
    [ERROR_CODES.MISSING_PARAMS]: "Missing parameters.缺少参数。",
    [ERROR_CODES.INCOMPATIBLE_PARAMETERS]: "Incompatible parameter combination.参数组合不兼容。",
    [ERROR_CODES.DUPLICATE_MODEL_NAME]: "Duplicate model name.模型名称重复。",
    [ERROR_CODES.PLAYER_INSUFFICIENT_CREDIT]: "Insufficient credit balance.Credit余额不足。",
    [ERROR_CODES.INVALID_REQUEST_BODY]: "Invalid request body.无效的请求,构建的请求体不正确。",
    [ERROR_CODES.INVALID_MESSAGES_SHAPE]: "messages[] contains invalid shape — content must be a string or array of {type:'text'|'image'|'image_url'|'file'|'audio'|'input_audio',...} parts.消息形状非法，content 必须是字符串或带有 type 字段的内容部分数组。",
    [ERROR_CODES.EMPTY_MESSAGES]: "messages[] is empty or all messages were filtered as invalid.消息为空或全部被判定为非法。",
    [ERROR_CODES.INTERNAL_ERROR]: "Internal server error.内部服务器错误。",
    [ERROR_CODES.INTERNAL_SERVER_AND_PROVIDER_ERROR]: "Server and AI provider error.服务器和AI提供商错误。",
    [ERROR_CODES.DATABASE_ERROR]: "Database error.数据库错误。",
    [ERROR_CODES.NETWORK_ERROR]: "Network error.网络错误。",
    [ERROR_CODES.INSUFFICIENT_CREDITS]: "Insufficient credit balance.积分余额不足。",
    [ERROR_CODES.INVALID_ENDPOINT]: "Invalid endpoint.无效的端点。",
    [ERROR_CODES.ENDPOINT_READ_ONLY]: "Model endpoint is read-only, cannot perform write operations.模型端点为只读模式,无法执行写操作。",
[ERROR_CODES.GATEWAY_AUTH_FAILED]: "Gateway authentication failed. Check AI_GATEWAY_API_KEY or deploy to Vercel for OIDC.网关认证失败，请检查AI_GATEWAY_API_KEY或部署到Vercel使用OIDC。",
    [ERROR_CODES.GATEWAY_MODEL_NOT_FOUND]: "Model not found in AI Gateway.AI网关中未找到该模型。",
    [ERROR_CODES.GATEWAY_RATE_LIMITED]: "AI Gateway rate limit exceeded.AI网关频率限制。",
    [ERROR_CODES.INVALID_SIZE_FORMAT]: "Invalid image size format.无效的图像尺寸格式。",
    [ERROR_CODES.INVALID_SIZE_VALUE]: "Invalid image size value.无效的图像尺寸值。",
    [ERROR_CODES.SIZE_EXCEEDS_LIMIT]: "Image size exceeds maximum limit.图像尺寸超过最大限制。",
    [ERROR_CODES.SIZE_NOT_MULTIPLE]: "Image size is not a specified multiple.图像尺寸不是指定倍数。",
    [ERROR_CODES.SIZE_NOT_ALLOWED]: "Image size is not in allowed list.图像尺寸不在允许的列表中。",
    [ERROR_CODES.IMAGE_INPUT_NOT_SUPPORTED]: "This model does not support image input.此模型不支持图像输入。",
    [ERROR_CODES.TOO_MANY_INPUT_IMAGES]: "Too many input images provided.提供的输入图像过多。",
    [ERROR_CODES.AUDIO_INPUT_NOT_SUPPORTED]: "This model does not support audio input.此模型不支持音频输入。",
    [ERROR_CODES.TOO_MANY_INPUT_AUDIOS]: "Too many input audios provided.提供的输入音频过多。",
    [ERROR_CODES.INVALID_VOICE_ID]: "Voice is not in the supported list.音色不在支持的列表中。",
    [ERROR_CODES.SUBTITLE_NOT_SUPPORTED]: "Subtitles are not supported for this model or granularity.该模型或该字幕粒度不支持字幕。",
    [ERROR_CODES.INVALID_OUTPUT_FORMAT]: "Invalid output_format.无效的 output_format 音频格式参数。",
    [ERROR_CODES.VOICE_MIX_CONFLICT]: "Provide either voice or voice_mix, not both.voice 与 voice_mix 只能二选一。",
    [ERROR_CODES.INVALID_VOICE_MIX]: "Invalid voice_mix (1-4 entries, each with a valid voice and weight 1-100).voice_mix 非法（1-4 个，每个需有效音色且权重 1-100）。",
    [ERROR_CODES.INVALID_AUDIO_TAG]: "Unknown inline tag in text.文本中包含未知的内联标记。",
    [ERROR_CODES.INTERJECTIONS_NOT_SUPPORTED]: "This model does not support interjection tags.该模型不支持语气词标记。",
    [ERROR_CODES.TIMEOUT_REACHED]: "AI request took too long, try using shorter prompts or other models.AI请求时间过长，尝试使用更短的提示词或者使用其他模型。",
    [ERROR_CODES.MODEL_RESOLUTION_LOOP]: "Model resolution configuration is incorrect, please contact our staff.模型解析配置不正确，请联系我们的工作人员。",
    [ERROR_CODES.MODERATION_FLAGGED]: "Content flagged by moderation.内容审核未通过。",
    [ERROR_CODES.OUTPUT_MODERATION_FLAGGED]: "AI output flagged by moderation.AI输出内容审核未通过。",
    [ERROR_CODES.MODERATION_SERVICE_UNAVAILABLE]: "Moderation service is temporarily unavailable.内容审核服务暂时不可用。",

    // User errors
    [ERROR_CODES.USER_NOT_FOUND]: "User not found.用户不存在。",
    [ERROR_CODES.FAILED_TO_FETCH_USER_INFO]: "Failed to fetch user info.获取用户信息失败。",
    [ERROR_CODES.FAILED_TO_GET_USER_ROLE]: "Failed to get user role.获取用户角色失败。",
    [ERROR_CODES.FAILED_TO_GET_USER_CREDITS]: "Failed to get user credits.获取用户积分失败。",
    [ERROR_CODES.FAILED_TO_FETCH_CREDIT_TRANSACTIONS]: "Failed to fetch credit transactions.获取积分交易记录失败。",

    // Game errors (additional)
    [ERROR_CODES.GAME_NAME_REQUIRED]: "Game name cannot be empty.游戏名称不能为空。",
    [ERROR_CODES.DEVELOPER_ROLE_REQUIRED]: "Developer role required.需要开发者权限。",
    [ERROR_CODES.FAILED_TO_CREATE_GAME]: "Failed to create game.创建游戏失败。",
    [ERROR_CODES.FAILED_TO_FETCH_GAMES]: "Failed to fetch games list.获取游戏列表失败。",
    [ERROR_CODES.FAILED_TO_DELETE_GAME]: "Failed to delete game.删除游戏失败。",
    [ERROR_CODES.FAILED_TO_UPDATE_GAME]: "Failed to update game status.更新游戏状态失败。",
    [ERROR_CODES.CANNOT_TRANSFER_GAME_TO_SAME_USER]: "Cannot transfer game to the same user.不能将游戏转移给同一用户。",
    [ERROR_CODES.FAILED_TO_TRANSFER_GAME]: "Failed to transfer game.转移游戏失败。",

    // Token errors
    [ERROR_CODES.TOKEN_NAME_REQUIRED]: "Token name is required.令牌名称不能为空。",
    [ERROR_CODES.FAILED_TO_CREATE_TOKEN]: "Failed to create token.创建令牌失败。",
    [ERROR_CODES.FAILED_TO_GET_TOKENS]: "Failed to get tokens.获取令牌失败。",
    [ERROR_CODES.TOKEN_ALREADY_EXISTS]: "Token already exists for this game.该游戏的令牌已存在。",
    [ERROR_CODES.TOKEN_LIMIT_REACHED]: "Maximum token limit reached (5 tokens per game).已达到令牌上限（每个游戏最多5个令牌）。",
    [ERROR_CODES.TOKEN_SPENDING_LIMIT_REACHED]: "Token spending limit reached. Your wallet still has balance, but this session's spending cap is exhausted.令牌消费限额已达。钱包仍有余额，但本次会话的消费上限已用尽。",

    // Support ticket errors
    [ERROR_CODES.TICKET_NOT_FOUND]: "Ticket not found.工单不存在。",
    [ERROR_CODES.ACCESS_DENIED]: "Access denied.访问被拒绝。",
    [ERROR_CODES.FAILED_TO_CREATE_TICKET]: "Failed to create ticket.创建工单失败。",
    [ERROR_CODES.FAILED_TO_UPDATE_TICKET]: "Failed to update ticket.更新工单失败。",

    // Invitation code errors
    [ERROR_CODES.INVITATION_CODE_REQUIRED]: "Invitation code cannot be empty.邀请码不能为空。",
    [ERROR_CODES.INVITATION_CODE_VALIDATION_ERROR]: "Error validating invitation code.验证邀请码时发生错误。",
    [ERROR_CODES.INVITATION_CODE_USE_ERROR]: "Error using invitation code.使用邀请码时发生错误。",
    [ERROR_CODES.LOGIN_REQUIRED_FOR_INVITATION]: "Login required to use invitation code.需要登录才能使用邀请码。",
    [ERROR_CODES.INVITATION_NOT_FOUND]: "Invitation not found.邀请不存在。",
    [ERROR_CODES.INVITATION_ALREADY_USED]: "Invitation has been revoked or already accepted.邀请已被撤销或已接受。",
    [ERROR_CODES.INVALID_INVITATION_ROLE]: "Invalid target role.目标角色无效。",
    [ERROR_CODES.EMAIL_ALREADY_INVITED]: "Email has already been invited or registered.该邮箱已被邀请或已注册。",
    [ERROR_CODES.INVALID_EMAIL]: "Please provide a valid email address.请提供有效的邮箱地址。",
    [ERROR_CODES.FAILED_TO_CREATE_INVITATION]: "Failed to create invitation.创建邀请失败。",
    [ERROR_CODES.FAILED_TO_REVOKE_INVITATION]: "Failed to revoke invitation.撤销邀请失败。",
    [ERROR_CODES.FAILED_TO_FETCH_INVITATION_HISTORY]: "Failed to fetch invitation history.获取邀请历史失败。",
    [ERROR_CODES.FAILED_TO_FETCH_INVITATION_CODES]: "Failed to fetch invitation codes.获取邀请码列表失败。",
    [ERROR_CODES.FAILED_TO_CREATE_INVITATION_CODE]: "Failed to create invitation code.创建邀请码失败。",
    [ERROR_CODES.INVALID_CONTACT_TYPE]: "Invalid contact type.联系方式类型无效。",

    // Player errors
    [ERROR_CODES.FAILED_TO_GET_PLAYER_CREDITS]: "Failed to get player credits.获取玩家积分失败。",
    [ERROR_CODES.FAILED_TO_FETCH_RECHARGE_RECORDS]: "Failed to fetch recharge records.获取充值记录失败。",
    [ERROR_CODES.FAILED_TO_FETCH_PROMOTIONS]: "Failed to fetch promotions.获取促销活动失败。",
    [ERROR_CODES.INVALID_PACKAGE]: "Invalid package.无效的套餐。",
    [ERROR_CODES.INVALID_AMOUNT]: "Invalid amount.无效的金额。",
    [ERROR_CODES.GIFT_CODE_REQUIRED]: "Valid gift code is required.需要有效的礼品码。",

    // Stripe/Payment errors
    [ERROR_CODES.WEBHOOK_NO_SIGNATURE]: "No signature.缺少签名。",
    [ERROR_CODES.WEBHOOK_SECRET_NOT_CONFIGURED]: "Webhook secret not configured.Webhook密钥未配置。",
    [ERROR_CODES.WEBHOOK_INVALID_SIGNATURE]: "Invalid signature.签名无效。",
    [ERROR_CODES.WEBHOOK_PROCESSING_FAILED]: "Webhook processing failed.Webhook处理失败。",
    [ERROR_CODES.INVALID_CUSTOM_AMOUNT]: "Invalid custom amount: must be between 10 and 10000.自定义金额无效：必须在10到10000之间。",

    // Admin errors
    [ERROR_CODES.PERMISSION_DENIED]: "Permission denied.权限不足。",
    [ERROR_CODES.FAILED_TO_FETCH_ADMIN_ACTIONS]: "Failed to fetch admin actions.获取管理员操作记录失败。",
    [ERROR_CODES.FAILED_TO_FETCH_USERS]: "Failed to fetch users.获取用户列表失败。",
    [ERROR_CODES.FAILED_TO_SET_ROLE]: "Failed to set role.设置角色失败。",
    [ERROR_CODES.FAILED_TO_MODIFY_CREDITS]: "Failed to modify credits.修改积分失败。",
    [ERROR_CODES.FAILED_TO_FETCH_CREDITS]: "Failed to fetch credits.获取积分失败。",
    [ERROR_CODES.FAILED_TO_BAN_USER]: "Failed to ban user.封禁用户失败。",
    [ERROR_CODES.FAILED_TO_UNBAN_USER]: "Failed to unban user.解封用户失败。",
    [ERROR_CODES.USER_ALREADY_BANNED]: "User is already banned.用户已经被封禁。",
    [ERROR_CODES.USER_NOT_BANNED]: "User is not banned.用户未被封禁。",
    [ERROR_CODES.CANNOT_BAN_HIGHER_ROLE]: "Cannot ban users with same or higher role.无法封禁同级或更高级别的用户。",
    [ERROR_CODES.CANNOT_UNBAN_HIGHER_ROLE]: "Cannot unban users with same or higher role.无法解封同级或更高级别的用户。",
    [ERROR_CODES.INVALID_ROLE]: "Invalid role.无效的角色。",
    [ERROR_CODES.ONLY_CREATOR_CAN_SET_CREATOR]: "Only creator can set creator role.只有创建者可以设置创建者角色。",
    [ERROR_CODES.ONLY_CREATOR_CAN_MODIFY_CREATOR]: "Only creator can modify creator role.只有创建者可以修改创建者角色。",
    [ERROR_CODES.ONLY_CREATOR_CAN_SET_SUPERADMIN]: "Only creator can set super admin role.只有创建者可以设置超级管理员角色。",
    [ERROR_CODES.ONLY_CREATOR_CAN_MODIFY_SUPERADMIN]: "Only creator can modify super admin role.只有创建者可以修改超级管理员角色。",
    [ERROR_CODES.ADMIN_CANNOT_DOWNGRADE_ADMIN]: "Admin cannot downgrade other admins, contact super admin or creator.管理员无法降级其他管理员，请联系超级管理员或创建者。",
    [ERROR_CODES.SUPERADMIN_CANNOT_MODIFY_CREATOR]: "Super admin cannot modify creator role.超级管理员无法修改创建者角色。",
    [ERROR_CODES.CANNOT_PROMOTE_SELF_TO_CREATOR]: "Cannot promote self to creator.无法给自己提升到创建者角色。",
    [ERROR_CODES.ONLY_CREATOR_CAN_INVITE_ADMIN]: "Only creator can invite admin.只有创建者可以邀请管理员。",
    [ERROR_CODES.ONLY_CREATOR_CAN_SYNC_ROLES]: "Only creator can sync roles.只有创建者可以执行角色同步。",
    [ERROR_CODES.SYNC_FAILED]: "Sync failed.同步失败。",
    [ERROR_CODES.SYNC_PARAMS_REQUIRED]: "Must specify userIds array or set syncAll to true.需要指定userIds数组或设置syncAll为true。",
    [ERROR_CODES.SEARCH_QUERY_REQUIRED]: "Search query is required.搜索内容是必需的。",
    [ERROR_CODES.SEARCH_SERVICE_UNAVAILABLE]: "Search service temporarily unavailable.搜索服务暂时不可用。",
    [ERROR_CODES.FAILED_TO_SEARCH_USERS]: "Failed to search users.搜索用户失败。",
    [ERROR_CODES.FAILED_TO_FETCH_ROLE_STATS]: "Failed to fetch role stats.获取角色统计失败。",
    [ERROR_CODES.FAILED_TO_BATCH_FETCH_USERS]: "Failed to batch fetch users.批量获取用户信息失败。",
    [ERROR_CODES.MAX_BATCH_SIZE_EXCEEDED]: "Maximum batch size is 100 users.一次最多只能查询100个用户。",
    [ERROR_CODES.USER_IDS_REQUIRED]: "User IDs array is required.用户ID数组是必需的。",
    [ERROR_CODES.USER_ID_REQUIRED]: "User ID is required.用户ID是必需的。",
    [ERROR_CODES.INVALID_CREDITS_AMOUNT]: "Invalid credits amount.无效的积分数量。",
    [ERROR_CODES.INVALID_OPERATION_TYPE]: "Invalid operation type.无效的操作类型。",
    [ERROR_CODES.AMOUNT_MUST_BE_POSITIVE]: "Amount must be greater than 0.金额必须大于0。",
    [ERROR_CODES.MAINTAINER_REQUIRED]: "Maintainer or higher permission required.权限不足，需要maintainer及以上权限。",

    // Developer account errors
    [ERROR_CODES.FAILED_TO_UPDATE_DEVELOPER_STATUS]: "Failed to update developer status.更新开发者状态失败。",
    [ERROR_CODES.DEVELOPER_UPGRADE_LOGIN_REQUIRED]: "Login required to apply for developer role.需要登录才能申请开发者权限。",
    [ERROR_CODES.FAILED_TO_GET_USER_INFO]: "Failed to get user info.无法获取用户信息。",

    // Notification errors
    [ERROR_CODES.NOTIFICATION_NOT_FOUND]: "Notification not found.通知不存在。",
    [ERROR_CODES.FAILED_TO_FETCH_NOTIFICATION]: "Failed to fetch notification.获取通知失败。",
    [ERROR_CODES.FAILED_TO_UPDATE_NOTIFICATION]: "Failed to update notification.更新通知失败。",
    [ERROR_CODES.FAILED_TO_DELETE_NOTIFICATION]: "Failed to delete notification.删除通知失败。",

    // Model reroute errors
    [ERROR_CODES.REROUTE_NOT_FOUND]: "Reroute not found.重路由规则不存在。",
    [ERROR_CODES.FAILED_TO_FETCH_REROUTES]: "Failed to fetch reroutes.获取重路由规则失败。",
    [ERROR_CODES.FAILED_TO_CREATE_REROUTE]: "Failed to create reroute.创建重路由规则失败。",
    [ERROR_CODES.FAILED_TO_DELETE_REROUTE]: "Failed to delete reroute.删除重路由规则失败。",

    // Model group errors
    [ERROR_CODES.GROUP_NOT_FOUND]: "Provider group not found.Provider组不存在。",
    [ERROR_CODES.TEMPLATE_NOT_FOUND]: "Template not found.模板不存在。",

    // Key Vault errors
    [ERROR_CODES.KEY_NOT_FOUND]: "Provider key not found.密钥不存在。",
    [ERROR_CODES.KEY_IN_USE]: "Key is in use by platform models.密钥正在被平台模型使用。",
    [ERROR_CODES.KEY_DELETE_FAILED]: "Failed to delete provider key.删除密钥失败。",

    // Gift code errors
    [ERROR_CODES.GIFT_CODE_ID_REQUIRED]: "Gift code ID is required.礼品码ID是必需的。",
    [ERROR_CODES.ACTIVATE_NOT_IMPLEMENTED]: "Activate function not implemented.激活功能未实现。",
    [ERROR_CODES.CREDITS_MUST_BE_POSITIVE]: "Credits must be a positive number.积分必须为正数。",
    [ERROR_CODES.MAX_USES_MUST_BE_POSITIVE]: "Max uses must be a positive number.最大使用次数必须为正数。",
    [ERROR_CODES.GIFT_NAME_REQUIRED]: "Gift name is required.缺少礼品名称。",

    // Steam auth errors
    [ERROR_CODES.STEAM_TICKET_REQUIRED]: "Steam ticket is required.需要Steam票据。",
    [ERROR_CODES.GAME_ID_REQUIRED]: "Game ID is required.游戏ID是必需的。",
    [ERROR_CODES.STEAM_AUTH_NOT_ENABLED]: "Steam authentication is not enabled for this game.此游戏未启用Steam认证。",
    [ERROR_CODES.INVALID_STEAM_CONFIG]: "Invalid Steam configuration.Steam配置无效。",
    [ERROR_CODES.STEAM_GAME_NOT_OWNED]: "User does not own the game on Steam.用户未拥有该Steam游戏。",

    // External API errors
    [ERROR_CODES.AUTHORIZATION_HEADER_REQUIRED]: "Authorization header required.需要Authorization请求头。",
    [ERROR_CODES.INVALID_TOKEN_OR_SERVER_ERROR]: "Invalid token or server error.令牌无效或服务器错误。",

    // Logs errors
    [ERROR_CODES.FAILED_TO_FETCH_LOGS]: "Failed to fetch logs.获取日志失败。",

    // Cron errors
    [ERROR_CODES.CRON_UNAUTHORIZED]: "Unauthorized.未授权。",

    // Action errors
    [ERROR_CODES.ACTION_REQUIRED]: "Game ID and action are required.游戏ID和操作是必需的。",
    [ERROR_CODES.REASON_REQUIRED]: "Reason is required.原因是必需的。",
    [ERROR_CODES.INVALID_ACTION]: "Invalid action.无效的操作。",
    [ERROR_CODES.INVALID_DISCOUNT_RATE]: "Valid discount rate (0.01-10.00) is required.折扣率必须在0.01到10.00之间。",

    // SDK version errors
    [ERROR_CODES.SDK_VERSION_NOT_FOUND]: "SDK version not found.SDK版本不存在。",
    [ERROR_CODES.SDK_VERSION_CONFLICT]: "SDK version already exists.SDK版本已存在。",
    [ERROR_CODES.SDK_VERSION_ALREADY_PUBLISHED]: "SDK version is already published.SDK版本已发布。",
    [ERROR_CODES.SDK_VERSION_ALREADY_DEPRECATED]: "SDK version is already deprecated.SDK版本已弃用。",
    [ERROR_CODES.SDK_VERSION_NOT_DEPRECATED]: "SDK version is not deprecated, cannot republish.SDK版本未被弃用，无法重新发布。",
    [ERROR_CODES.FAILED_TO_CREATE_SDK_VERSION]: "Failed to create SDK version.创建SDK版本失败。",
    [ERROR_CODES.FAILED_TO_UPDATE_SDK_VERSION]: "Failed to update SDK version.更新SDK版本失败。",
    [ERROR_CODES.FAILED_TO_DELETE_SDK_VERSION]: "Failed to delete SDK version.删除SDK版本失败。",

    // Generation Task errors
    [ERROR_CODES.TASK_NOT_FOUND]: "Task not found.任务不存在。",
    [ERROR_CODES.TASK_ACCESS_DENIED]: "Access to task denied.无权访问该任务。",
    [ERROR_CODES.TASK_POLL_TOO_FAST]: "Polling too fast, please slow down.轮询过快，请降低频率。",
    [ERROR_CODES.TASK_ALREADY_COMPLETED]: "Task already completed.任务已完成。",
    [ERROR_CODES.TASK_CREATION_FAILED]: "Failed to create task.创建任务失败。",

    // 3D Generation / Tripo errors
    [ERROR_CODES.TRIPO_RATE_LIMIT]: "Rate limit exceeded, please retry later.超出频率限制，请稍后重试。",
    [ERROR_CODES.TRIPO_TASK_NOT_FOUND]: "3D generation task not found.3D生成任务不存在。",
    [ERROR_CODES.TRIPO_UNSUPPORTED_TYPE]: "Unsupported task type.不支持的任务类型。",
    [ERROR_CODES.TRIPO_CONTENT_POLICY]: "Content rejected due to policy violation.内容因违反政策被拒绝。",
    [ERROR_CODES.TRIPO_INSUFFICIENT_CREDITS]: "Insufficient credits for 3D generation.3D生成积分不足。",
    [ERROR_CODES.TRIPO_VERSION_DEPRECATED]: "Model version deprecated, please use a newer version.模型版本已弃用，请使用更新版本。",
    [ERROR_CODES.TRIPO_MODEL_TOO_COMPLEX]: "Model too complex to process.模型过于复杂无法处理。",

    // Input validation for 3D generation
    [ERROR_CODES.PROMPT_TOO_LONG]: "Prompt exceeds maximum length of 1024 characters.提示词超过1024字符的最大长度。",
    [ERROR_CODES.NEGATIVE_PROMPT_TOO_LONG]: "Negative prompt exceeds maximum length of 255 characters.反向提示词超过255字符的最大长度。",
    [ERROR_CODES.PROMPT_REQUIRED]: "Prompt is required.提示词是必需的。",
  }

  return messages[code] || "未知错误"
}
