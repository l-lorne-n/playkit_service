/**
 * 身份与密钥页面的客户端数据契约。
 *
 * 客户端组件不得从 `_loaders.ts` 或 `@playkit/db` 导入，仅依赖下面这些类型。
 */

export type AuthBasics = {
  name: string
  shortName: string | null
  description: string | null
  channelType: string
}

export type DeveloperTokenRow = {
  id: string
  name: string | null
  createdAt: string
  lastUsedAt: string | null
  expiresAt: string | null
  availableBalanceUsd: string | null
  /**
   * Raw scope set on the token (bundle aliases and/or canonical atoms). The
   * table derives the Purpose label and the distribution-safety badges from
   * this, expanding any bundle via `@playkit/auth/scopes#expandBundle`.
   */
  scopes: string[]
}

export type SteamConfig = {
  /** 该 channel 是否是 steam 渠道（steam_* 开头）——永远启用 steam auth */
  isSteamChannel: boolean
  enabled: boolean
  appId: string | null
  /** API Key 写入后即加密存储，永不回显；只告诉前端"是否已配置" */
  hasApiKey: boolean
}

export type AuthBundle = {
  ownerId: string
  channelId: string
  channelName: string
  channelType: string
  isModifiable: boolean
  basics: AuthBasics
  tokens: DeveloperTokenRow[]
  steam: SteamConfig
  /** 是否允许新建 token（受最多数量限制 + hosted/suspended 约束） */
  canCreateToken: boolean
  tokenLimit: number
}

export type AuthView =
  | { kind: "no-channel"; channels: [] }
  | {
      kind: "loaded"
      bundle: AuthBundle
      channels: { id: string; name: string; channelType: string | null }[]
    }
