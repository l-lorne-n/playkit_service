// Token Channel 类型定义
// Channel 用于区分不同来源的 token，并控制互斥行为

// 互斥 Channel - 同一 channel 内新 token 会吊销旧 token
// TODO [Recommendation 4]: 计划删除 'external' 和 'deprecated_nogameid_headless'
// - 'external': 已被 'external_auth' 取代，迁移后删除
// - 'deprecated_nogameid_headless': 无 game_id 绑定的旧流程，待废弃
// 预计时间: 2025 Q2 完成迁移后删除
export const EXCLUSIVE_CHANNELS = [
  'external',                       // [DEPRECATED] 旧版 web 登录，已被 external_auth 取代
  'steam',                          // Steam 登录
  'backend',                        // 后端服务
  'deprecated_nogameid_headless',   // [DEPRECATED] 废弃的无 game_id 验证码登录
] as const;

// 非互斥 Channel - 不会互相吊销
// game_id 不为 NULL 的 token 天然是非互斥的
export const NON_EXCLUSIVE_CHANNELS = [
  'game_headless',      // 验证码登录 (绑定 game_id)
  'external_auth',      // OAuth/External Auth 登录 (绑定 game_id)
  'device_auth',        // Device Authorization Flow (绑定 game_id)
] as const;

export type ExclusiveChannel = typeof EXCLUSIVE_CHANNELS[number];
export type NonExclusiveChannel = typeof NON_EXCLUSIVE_CHANNELS[number];
export type TokenChannel = ExclusiveChannel | NonExclusiveChannel;

/**
 * 检查 channel 是否为互斥类型
 * 互斥 channel 内的新 token 会吊销同一用户同一 channel 的旧 token
 */
export function isExclusiveChannel(channel: string): boolean {
  return (EXCLUSIVE_CHANNELS as readonly string[]).includes(channel);
}

// 废弃的 Channel 列表
const DEPRECATED_CHANNELS = ['deprecated_nogameid_headless', 'external'] as const;

/**
 * 检查 channel 是否为废弃类型
 * 废弃的 channel 签发的 token 只能访问旧游戏（2026-01-01 前创建的游戏）
 */
export function isDeprecatedChannel(channel: string): boolean {
  return (DEPRECATED_CHANNELS as readonly string[]).includes(channel);
}

/**
 * 记录废弃 channel 使用警告
 * 用于追踪废弃 channel 的使用情况，便于迁移计划
 */
export function logDeprecatedChannelUsage(channel: string, context: string): void {
  if (isDeprecatedChannel(channel)) {
    console.warn(
      `[DEPRECATED CHANNEL] Channel "${channel}" is deprecated and will be removed in 2025 Q2. ` +
      `Context: ${context}. ` +
      `Please migrate to game-bound tokens with 'game_headless', 'external_auth', or 'device_auth' channel.`
    );
  }
}
