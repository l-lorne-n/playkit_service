// 统一的类型定义文件
// 所有数据库相关的接口和类型定义

import type { DistributionChannel } from "./operations/channel-types"

// Re-export for convenience
export type { DistributionChannel } from "./operations/channel-types"

// Key Vault 相关类型
export interface ProviderKey {
  id: string
  provider: string
  key_name: string
  description: string | null
  encrypted_api_key: string
  is_active: boolean | null
  usage_count: number | null
  consecutive_errors: number | null
  last_used_at: string | null
  last_success_at: string | null
  last_error_at: string | null
  expires_at: string | null  // 密钥有效期
  created_at: string | null
  updated_at: string | null
}

export interface KeyVaultStats {
  totalKeys: number
  activeKeys: number
  inactiveKeys: number
  keysWithErrors: number
  providers: Array<{
    provider: string
    key_count: number
    active_count: number
    error_count: number
  }>
}

export interface Game {
  id: string
  name: string
  description?: string | null
  // 创建人（最初建游戏的用户）。仅作溯源——绝不用于计费/鉴权（用 owner_id）。
  initial_created_by: string
  created_at: string
  updated_at: string
  is_suspended: boolean
  suspended_by: string | null
  suspended_at: string | null
  suspension_reason: string | null
  is_hosted: boolean
  hosted_by: string | null
  hosted_at: string | null
  hosting_reason: string | null
  discount_rate: number
  deleted_at: string | null
  // 谁付费: player=玩家付费, developer=开发者付费
  billing_to?: 'player' | 'developer'
  // 计费模式: on_demand=按量计费, iap=IAP, free=免费
  billing_mode?: 'on_demand' | 'iap' | 'free'
  // Steam 集成配置
  enable_steam_auth?: boolean
  steam_app_id?: string | null
  steam_web_api_key?: string | null
  // 内容审核配置
  enable_input_moderation?: boolean
  input_moderation_strategy?: 'flag' | 'error'
  enable_output_moderation?: boolean
  output_moderation_strategy?: 'flag' | 'error'
  // 阻止玩家Token访问标准AI端点（不影响微后端）
  block_player_ai_access?: boolean
  // 通知与告警偏好（Studio `/configure/notifications` 写入，JSONB 自由扩展）
  notification_settings?: Record<string, unknown> | null
  // 品牌素材：icon_url=方形 Logo，promo_image_url=宣传图（登录页 hero 大图）
  icon?: string | null
  icon_url?: string | null
  promo_image_url?: string | null
  // 用户信息字段（从JOIN查询获取）
  user_first_name?: string | null
  user_last_name?: string | null
  user_email?: string | null
  user_phone?: string | null
  user_avatar?: string | null

  // ============================================
  // Multi-channel distribution fields (new)
  // ============================================

  // 权威所有者：组织 ID (org_xxx) 或个人工作区用户 ID (user_xxx)。
  // 计费 / 鉴权一律以此为准（已 NOT NULL，回填完成）。
  owner_id: string

  // Creator: the user who created this game (for audit and org member permissions)
  created_by?: string | null

  // Reference to the parent title (game product)
  title_id?: string | null

  // Distribution channel type
  channel_type?: DistributionChannel

  // Parent channel type (for subchannels like steam_demo -> steam_release)
  parent_channel?: DistributionChannel | null

  // Configuration sync from another channel
  config_sync_source_id?: string | null
  is_config_synced?: boolean

  // Populated via JOIN when fetching with title info
  title?: Title | null
}

// ============================================
// Title (Game Product) type
// A Title represents a game product that can have multiple channel versions
// ============================================

export interface Title {
  id: string
  name: string
  description?: string | null

  // Owner: organization ID (org_xxx) or user ID (user_xxx for personal workspace)
  owner_id: string

  // Creator: the user who created this title (for audit)
  created_by: string

  // Default configuration (inherited by new channel versions)
  default_billing_to?: 'player' | 'developer'
  default_billing_mode?: 'on_demand' | 'iap' | 'free'
  default_enable_input_moderation?: boolean
  default_input_moderation_strategy?: 'flag' | 'error'
  default_enable_output_moderation?: boolean
  default_output_moderation_strategy?: 'flag' | 'error'

  // Icon
  icon?: string | null
  icon_url?: string | null

  // Timestamps
  created_at: string
  updated_at: string
  deleted_at?: string | null

  // Populated via JOIN when fetching with games info
  games?: Game[]
  channel_count?: number
}

// ============================================
// TTS Custom Voices
// ============================================

export type TtsVoiceSource = 'design' | 'clone'
export type TtsVoiceStatus = 'active' | 'deleted' | 'pending_activation'

export interface TtsVoice {
  id: string
  voice_id: string
  name: string
  description: string | null
  source: TtsVoiceSource
  design_prompt: string | null
  base_model: string
  default_settings: Record<string, unknown> | null
  preview_text: string | null
  preview_audio_hex: string | null
  preview_audio_format: string | null
  owner_title_id: string
  owner_id: string
  created_by: string
  status: TtsVoiceStatus
  activated_at: string | null
  activation_error: string | null
  created_at: string
  updated_at: string
  deleted_at: string | null
}

export interface TtsVoiceLink {
  id: string
  tts_voice_id: string
  owner_title_id: string
  owner_id: string
  created_by: string
  created_at: string
  deleted_at: string | null
}

export interface TtsVoiceListItem extends Omit<TtsVoice, 'preview_audio_hex'> {
  has_preview_audio: boolean
  link_id: string | null
  is_linked: boolean
  linked_at: string | null
}

export interface ModelEndpoint {
  id: string
  game_id: string
  model_name: string
  corresponding_model_name: string
  provider: string
  base_url: string
  api_key: string | null
  key_reference: string | null // 密钥引用字段
  status: string | null
  consecutive_errors: number
  last_error_at: string | null
  last_error_message: string | null
  last_success_at: string | null
  created_at: string | null
  updated_at: string | null
  is_admin_suspended: boolean | null
  admin_suspended_by: string | null
  admin_suspended_at: string | null
  admin_suspension_reason: string | null
  input_cost_usd_per_mtok: number | null
  output_cost_usd_per_mtok: number | null
  usage_usd: number | null
  credit_consumed: number | null
  deleted_at: string | null
  is_platform_model: boolean
  template_id: string | null
  billing_enabled: boolean | null
  usd_cost_per_call: number
  billing_mode: string
  model_type: string | null
  icon: string | null
  // 尺寸验证字段（从模板表JOIN获取）
  size_validation_mode?: 'free' | 'multiplier' | 'enum' | 'aspectRatio' | null
  size_validation_max_width?: number | null
  size_validation_max_height?: number | null
  size_validation_multiplier?: number | null
  size_validation_enum?: string[] | null
  size_aspect_ratio_map?: Record<string, string> | null
}

export interface EndpointUsageRecord {
  id: string
  endpoint_id: string
  user_id: string
  game_id: string
  prompt_tokens: number
  completion_tokens: number
  total_tokens: number
  total_cost_usd: number
  input_cost_snapshot: number
  output_cost_snapshot: number
  usd_cost_per_call_snapshot: number
  discount_rate_snapshot: number
  created_at: string
}

export interface EndpointError {
  id: string
  endpoint_id: string
  game_id: string
  error_code: string
  status_code: number | null
  error_message: string | null
  raw_response: string | null
  created_at: string
}

// Token Scope 类型
export type TokenScope = 'player:play' | 'developer:full'

export interface Token {
  id: string
  game_id: string | null  // null = 通用player token
  user_uuid: string
  owner_id?: string | null  // Token owner: org_xxx for organization, user_xxx for personal
  created_by?: string | null  // User who created this token (for revocation on member leave)
  channel: string | null  // 新增：token channel (backend, external, etc.)
  name: string | null
  /**
   * Token scope set. Bundle aliases (`'developer:full'` / `'player:play'`)
   * and canonical atoms (`'game:edit'`, `'token:read'`, …) can co-exist in
   * the array; `@playkit/auth/scopes#resolveScopes` expands bundles at
   * enforcement time. Empty array = no permissions. Existing rows migrated
   * by `0016_token_scope_to_scopes.sql` map the legacy single value as a
   * one-element array, preserving SDK init behaviour byte-for-byte.
   */
  scopes: string[]
  is_active: boolean
  created_at: string
  last_used_at: string | null
  expires_at: string | null
  available_balance_usd: string | null  // 消费限额 (NULL = 无限)
  client_id?: string | null  // 来源客户端标识
}

export interface AdminAction {
  id: string
  admin_user_id: string
  action_type: string
  target_type: string
  target_id: string
  details: any
  created_at: string
}

export interface GameTransfer {
  id: string
  game_id: string
  from_user_id: string
  to_user_id: string
  transferred_by: string
  transfer_reason: string | null
  created_at: string
}

export interface UserCredit {
  id: string
  user_id: string
  credits: number
  last_refresh_date: string
  created_at: string
  updated_at: string
}

export interface GiftCode {
  id: string
  code: string
  credits: string  // Drizzle returns numeric as string
  max_uses: number | null
  current_uses: number | null
  created_by: string
  expires_at: string | null
  is_active: boolean | null
  created_at: string | null
  updated_at: string | null
}

export interface StripePayment {
  id: string
  user_id: string
  stripe_session_id: string
  stripe_payment_intent: string | null
  package_id: string
  credits_purchased: number
  amount_paid: number // in cents
  currency: string
  status: string
  created_at: string
  updated_at: string
}

export interface GiftCodeRedemption {
  id: string
  gift_code_id: string | null
  user_id: string
  credits_received: string  // Drizzle returns numeric as string
  redeemed_at: string | null
  // Optional fields populated via JOIN
  code?: string
  original_credits?: string
}

// Multi-provider group for failover, load balancing, and A/B testing
export interface ModelProviderGroup {
  id: string
  model_name: string                    // Display name (e.g., "GPT-4o")
  model_type: 'text' | 'image' | 'transcription' | 'tts' | '3d'
  description: string | null
  enable_failover: boolean
  max_failover_attempts: number
  failover_delay_ms: number
  icon: string | null
  created_at: string
  updated_at: string
  deleted_at: string | null
  // Image input capability
  supports_image_input?: boolean
  max_input_images?: number | null
  // Multimodal text model (uses text API but outputs images)
  is_multimodal_text_model?: boolean
  // Audio input capability
  supports_audio_input?: boolean
  max_input_audios?: number | null
  // TTS subtitle capability
  supports_subtitle?: boolean
  supports_subtitle_granularity?: string[] | null
  // Image output size validation
  size_validation_mode?: string | null
  size_validation_max_width?: number | null
  size_validation_max_height?: number | null
  size_validation_multiplier?: number | null
  size_validation_enum?: string[] | null
  size_aspect_ratio_map?: Record<string, string> | null
}

export interface PlatformModelTemplate {
  id: string
  /**
   * Catalog binding code, e.g. "gpt-4o@openai". UNIQUE after migration 0011b.
   *
   * Optional in the type because:
   *   - Pre-0011b, legacy INSERT paths don't know about it; making it required
   *     would force a coordinated rewrite of every writer in the same PR.
   *   - SELECTs from a DB that hasn't yet run 0011a will not project the field.
   *
   * Post-0011a the column exists but may be NULL; post-0011b it is NOT NULL.
   * The catalog framework (projection.ts) always supplies it, so any row that
   * originates from the catalog has it populated.
   */
  code?: string
  model_name: string
  corresponding_model_name: string
  provider: string
  base_url: string
  /** SDK type resolved from binding.sdkType ?? provider.sdkType at projection time. */
  sdk_type?: string | null
  api_key: string | null
  api_key_id?: string | null
  api_key_pool?: boolean
  key_reference: string | null // 密钥引用字段
  usd_cost_per_call: number | string  // Drizzle returns numeric as string
  input_cost_usd_per_mtok: number | string
  output_cost_usd_per_mtok: number | string
  is_active: boolean
  is_recommended?: boolean | null // 是否在前端显示推荐badge（仅用于UI展示）
  billing_enabled: boolean
  billing_mode: string | null  // 'token' | 'call' | 'hybrid' but nullable in schema
  model_type?: string | null
  model_description?: string | null
  series?: string | null
  icon: string | null
  speed?: number | null // 模型速度等级 1-5，1=慢(显示乌龟)，2-5=快(显示对应数量闪电)
  size_validation_mode?: 'free' | 'multiplier' | 'enum' | 'aspectRatio' | string | null
  size_validation_max_width?: number | null
  size_validation_max_height?: number | null
  size_validation_multiplier?: number | string | null  // Drizzle returns numeric as string
  size_validation_enum?: string[] | null
  size_aspect_ratio_map?: Record<string, string> | null  // {"1024x1024": "1:1", "1792x1024": "16:9"}
  deleted_at: string | null // 软删除时间戳
  created_at: string | null
  updated_at: string | null

  // Multi-provider support fields
  group_id: string | null               // Reference to model_provider_groups
  weight: number                        // Traffic share WITHIN a failover tier (0-100)
  priority?: number                     // Failover tier: 1=primary, 2=backup, … (default 1)
  is_official?: boolean                  // The first-party binding a studio's BYOK key activates
  // Health tracking is now in Redis (see lib/db/model-groups.ts for helpers)

  // Image input capability fields
  supports_image_input?: boolean        // Whether model accepts image input (for img2img)
  max_input_images?: number | null      // Maximum number of input images allowed

  // TTS subtitle capability
  supports_subtitle?: boolean                   // Whether the TTS model can emit timestamp subtitles
  supports_subtitle_granularity?: string[] | null  // Supported granularities (sentence/word/word_streaming)
  supports_interjections?: boolean              // Whether the TTS model interprets inline interjection tags ((laughs) etc.)

  // Multimodal text model (uses text API but outputs images, e.g., GPT-4o)
  is_multimodal_text_model?: boolean

  // Model specification fields (synced from models.dev)
  context_window?: number | null
  max_output_tokens?: number | null
  supports_reasoning?: boolean
  supports_tool_call?: boolean
  supports_structured_output?: boolean

  // models.dev persistent anchor — providerId/modelId pinned by admin; enables O(1) lookup
  models_dev_provider_id?: string | null
  models_dev_model_id?: string | null
  // Snapshot of upstream values at last sync time (shape: { fetchedAt, providerId, modelId, data: {...} })
  models_dev_snapshot?: Record<string, unknown> | null
}

// Provider selection result
export interface ProviderSelectionResult {
  template: PlatformModelTemplate
  group: ModelProviderGroup | null
  alternatives: PlatformModelTemplate[]
  selectionReason: 'direct' | 'weighted' | 'failover'
  attemptIndex: number
}

export interface CreditTransaction {
  id: string
  user_id: string
  amount: number
  transaction_type: string
  description: string
  game_id: string | null
  token_id: string | null
  related_data: any
  created_at: string
}

export interface AdminStats {
  totalUsers: number
  activeGames: number
  totalApiCalls: number
  availableGiftCodes: number
  totalCreditsDistributed: number
  monthlyApiCalls: number
}

export interface DeveloperAccount {
  id: string
  user_id: string
  balance: number
  total_recharged: number
  total_consumed: number
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface DeveloperRecord {
  id: string
  developer_account_id: string
  user_id: string
  model_usage_id: string
  game_id: string
  amount: number
  balance_before: number
  balance_after: number
  model_name: string | null
  provider: string | null
  prompt_tokens: number
  completion_tokens: number
  total_tokens: number
  created_at: string
}

export interface DeveloperGiftType {
  id: string
  name: string
  display_name: string
  description: string | null
  gift_type: 'balance' | 'credits' | 'features'
  amount: number
  metadata: any
  is_active: boolean
  auto_claim: boolean
  claim_condition: any
  created_at: string
  updated_at: string
}

export interface DeveloperGiftClaim {
  id: string
  user_id: string
  gift_type_id: string
  claimed_at: string
  amount_claimed: number
  status: 'claimed' | 'processed' | 'failed'
  metadata: any
  processed_at: string | null
}

// 充值活动相关类型
export interface RechargePromotion {
  id: string
  name: string
  display_name: string
  description: string | null
  promotion_type: 'first_recharge' | 'cumulative' | 'time_limited'
  discount_rate: number | null
  discount_amount: number | null
  max_discount: number | null
  min_amount: number | null
  is_active: boolean
  valid_from: string | null
  valid_until: string | null
  metadata: any
  created_at: string
  updated_at: string
}

export interface RechargePromotionClaim {
  id: string
  promotion_id: string
  user_id: string
  recharge_record_id: string | null
  original_amount: number
  discount_amount: number
  final_amount: number
  claimed_at: string
}

// Model Reroute 相关类型
export interface ModelReroute {
  id: string
  source_model_name: string
  target_model_name: string
  is_active: boolean
  reroute_type: 'alias' | 'default_models' | 'temporary'
  reason: string | null
  created_by: string
  created_at: string
  updated_at: string
}

// 默认模型映射信息（用于SDK虚拟名称）
export interface DefaultModelMapping {
  virtualName: string          // SDK中使用的虚拟名称（如 chat-model）
  templateName: string          // 指向的模板名称
  template: PlatformModelTemplate  // 模板详细信息
  rerouteId: string            // 重路由规则ID
}

// System Notification 相关类型
export interface NotificationConditions {
  model_names?: string[]
  game_ids?: string[]
  developer_ids?: string[]
  time_range?: {
    start: string
    end: string
  }
}

export interface SystemNotification {
  id: string
  title: string
  message: string
  type: 'info' | 'warning' | 'error'
  is_active: boolean
  conditions: NotificationConditions
  created_by: string
  start_time: string | null
  end_time: string | null
  created_at: string
  updated_at: string
}

// Refresh Token 类型
export interface RefreshToken {
  id: string
  user_uuid: string
  game_id: string | null
  channel: string
  access_token_id: string
  expires_at: string
  is_revoked: boolean
  created_at: string
  last_used_at: string | null
}

// Device Auth Session 类型 (用于 Device Authorization Flow)
export type DeviceAuthSessionStatus = 'pending' | 'authorized' | 'denied' | 'expired' | 'consumed'

export interface DeviceAuthSession {
  id: string  // das-{uuid} 格式
  game_id: string | null  // null for global developer scope
  code_challenge: string
  code_challenge_method: string
  // RFC 6749 §3.3 space-delimited scope grant. Holds one bundle alias for the
  // legacy single-scope flows (`player:play` / `developer:full`) or a
  // space-delimited atom/alias set for a granular device-auth request. Parse
  // with `parseScopeRequest` from @playkit/auth/scopes.
  scope: string
  status: DeviceAuthSessionStatus
  user_uuid: string | null
  token_id: string | null
  expires_at: string
  poll_interval_seconds: number
  last_polled_at: string | null
  created_at: string
  authorized_at: string | null
  client_ip: string | null
  client_user_agent: string | null
  // 发起方 SDK（X-SDK-Type 头，initiate 时落库）
  sdk_type: string | null
}

// SDK版本管理相关类型
export type SDKVersionStatus = 'draft' | 'published' | 'deprecated'
export type SDKPlatform = 'javascript' | 'unity' | 'godot' | 'unreal'
export type SDKChannel = 'stable' | 'canary' | 'beta' | string  // 支持自定义通道

export interface SDKVersion {
  id: string
  platform: SDKPlatform
  version: string                    // 显示版本号 (如 v1.0.0)
  release_tag: string                // GitHub release tag
  channel: SDKChannel                // 发布通道 (stable, canary, beta等)
  download_url: string | null        // 主下载地址
  changelog: string | null           // JSON格式 {zh: "...", en: "..."}
  status: SDKVersionStatus
  min_engine_version: string | null  // 最低引擎版本要求
  is_recommended: boolean            // 是否为推荐版本（置顶显示）
  deprecation_reason: string | null  // i18n废弃原因 JSON格式 {zh: "...", en: "..."}
  created_by: string
  published_by: string | null
  published_at: string | null
  created_at: string
  updated_at: string
}

// Generation Task 相关类型（用于异步生成任务：3D、音频、视频等）
export type GenerationTaskStatus =
  | 'queued'     // 排队中
  | 'running'    // 处理中
  | 'success'    // 成功
  | 'failed'     // 失败
  | 'banned'     // 内容违规
  | 'expired'    // 已过期
  | 'cancelled'  // 已取消

export type GenerationTaskType = '3d' | 'audio' | 'video'  // 可扩展

export interface GenerationTask {
  id: string                              // gt-{type}-{uuid} 格式
  task_type: GenerationTaskType
  game_id: string
  user_id: string
  token_id: string
  /** Legacy anchor id; null on new rows (FK removed, bound via model_name). */
  template_id: string | null
  model_name: string
  provider: string
  input: Record<string, any>              // 任务输入参数
  output: Record<string, any> | null      // 任务输出结果
  status: GenerationTaskStatus
  progress: number                        // 0-100
  provider_task_id: string | null         // Provider 端的任务 ID
  error_code: string | null
  error_message: string | null
  cost_usd: number
  credit_charged: number
  billing_processed: boolean
  poll_interval_seconds: number
  last_polled_at: string | null
  created_at: string
  updated_at: string
  completed_at: string | null
  expires_at: string
}

// ============================================
// Users 表类型（新）
// ============================================

export interface User {
  clerk_user_id: string
  preferred_engine: string | null
  experience_level: string | null
  primary_use_case: string | null
  source: string | null
  created_at: string
  updated_at: string
}

export interface UserPreferences {
  preferred_engine?: string | null
  experience_level?: string | null
  primary_use_case?: string | null
}

// ============================================
// User Survey Responses 表类型（新）
// ============================================

export interface UserSurveyResponse {
  id: string
  user_id: string
  survey_version: string
  responses: SurveyResponsesV1
  is_complete: boolean
  completed_at: string | null
  skipped_at: string | null
  skip_count: number
  created_at: string
}

// v1 版本问卷答案结构
export interface SurveyResponsesV1 {
  occupation?: 'student' | 'indie_developer' | 'developer' | 'enterprise' | 'planner'
  engine_preference?: 'unity' | 'godot' | 'unreal' | 'javascript'
  experience_years?: number
  ai_purpose?: Array<'embed_npc' | 'dialogue' | 'new_gameplay' | 'other'>
  referral_source?: 'xiaohongshu' | 'friend' | 'class' | 'other'
}

export interface SurveyStatus {
  hasResponse: boolean
  isComplete: boolean
  skipCount: number
  version: string
}

// ============================================
// Developer Profile Types（旧，待删除）
// ============================================

export type Occupation = 'student' | 'indie_developer' | 'developer' | 'enterprise' | 'planner'
export type AIPurpose = 'embed_ai' | 'new_gameplay' | 'other'
export type EnginePreference = 'unity' | 'javascript'
export type ExperienceLevel = 'experienced' | 'no_experience'
export type ReferralSource = 'xiaohongshu' | 'friend' | 'class'

// ============================================================================
// Per-game collaboration (added in migration 0014)
// ============================================================================

export type GameRole = 'owner' | 'editor' | 'viewer'

export interface GameMember {
  id: string
  game_id: string
  user_id: string                // Clerk user_xxx
  game_role: GameRole
  invited_by: string             // user_xxx who granted access
  invited_at: string             // ISO timestamp
}

/** @deprecated 使用 UserSurveyResponse 代替 */
export interface DeveloperProfile {
  id: string
  user_id: string
  occupation: Occupation | null
  ai_purpose: AIPurpose | null
  engine_preference: EnginePreference | null
  experience_level: ExperienceLevel | null
  referral_source: ReferralSource | null
  custom_data: Record<string, any>
  is_completed: boolean
  skipped_at: string | null
  skip_count: number
  created_at: string
  updated_at: string
}
