// Token 配置
// 集中管理 token 相关的配置参数

export const TOKEN_CONFIG = {
  // Access Token 有效期（天）- 保持现有 7 天
  ACCESS_TOKEN_EXPIRES_DAYS: 7,

  // Refresh Token 有效期（天）
  REFRESH_TOKEN_EXPIRES_DAYS: 14,

  // 旧游戏截止日期
  // 在此日期之前创建的游戏为旧游戏，可以使用 deprecated token 访问
  LEGACY_CUTOFF_DATE: '2026-01-01T00:00:00Z',
} as const;

/**
 * 获取 Access Token 有效期（毫秒）
 */
export function getAccessTokenExpiresMs(): number {
  return TOKEN_CONFIG.ACCESS_TOKEN_EXPIRES_DAYS * 24 * 60 * 60 * 1000;
}

/**
 * 获取 Access Token 有效期（秒）
 */
export function getAccessTokenExpiresSec(): number {
  return TOKEN_CONFIG.ACCESS_TOKEN_EXPIRES_DAYS * 24 * 60 * 60;
}

/**
 * 获取 Refresh Token 有效期（毫秒）
 */
export function getRefreshTokenExpiresMs(): number {
  return TOKEN_CONFIG.REFRESH_TOKEN_EXPIRES_DAYS * 24 * 60 * 60 * 1000;
}

/**
 * 获取 Refresh Token 有效期（秒）
 */
export function getRefreshTokenExpiresSec(): number {
  return TOKEN_CONFIG.REFRESH_TOKEN_EXPIRES_DAYS * 24 * 60 * 60;
}

/**
 * 获取旧游戏截止日期
 */
export function getLegacyCutoffDate(): Date {
  return new Date(TOKEN_CONFIG.LEGACY_CUTOFF_DATE);
}
