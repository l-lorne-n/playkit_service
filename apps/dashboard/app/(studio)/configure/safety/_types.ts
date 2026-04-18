/**
 * 内容安全 / 访问控制页面的客户端类型。
 *
 * 重要：
 * - 严格从 server → client 的数据契约；客户端组件**不得**从 `_loaders.ts` 或 `@playkit/db` 导入。
 * - 字段命名走 camelCase，避免在客户端直接暴露数据库 snake_case。
 */

export type ModerationStrategy = "error" | "warn" | "pass"

export type SafetyBundle = {
  ownerId: string
  channelId: string
  channelName: string
  channelType: string
  isModifiable: boolean
  /** 输入审核（玩家 prompt → 模型）是否启用 */
  enableInputModeration: boolean
  inputModerationStrategy: ModerationStrategy
  /** 输出审核（模型 completion → 玩家）是否启用 */
  enableOutputModeration: boolean
  outputModerationStrategy: ModerationStrategy
  /** 总开关：阻止玩家 Token 访问标准 AI 端点 */
  blockPlayerAiAccess: boolean
}

export type SafetyView =
  | { kind: "no-channel"; channels: [] }
  | {
      kind: "loaded"
      bundle: SafetyBundle
      channels: { id: string; name: string; channelType: string | null }[]
    }
