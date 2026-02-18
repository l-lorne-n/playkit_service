/**
 * 验证码生成和验证工具
 * 用于生成、hash 和验证验证码
 */

import bcrypt from 'bcryptjs'

/**
 * 验证码配置常量
 */
export const VERIFICATION_CODE_CONFIG = {
  /** 验证码长度 (位数) */
  CODE_LENGTH: 6,
  /** 验证码过期时间 (分钟) */
  EXPIRY_MINUTES: 5,
  /** Bcrypt salt rounds */
  SALT_ROUNDS: 10
} as const

/**
 * 生成随机的6位数字验证码
 *
 * @returns 6位数字字符串
 */
export function generateVerificationCode(): string {
  // 生成 100000 到 999999 之间的随机数
  const min = Math.pow(10, VERIFICATION_CODE_CONFIG.CODE_LENGTH - 1)
  const max = Math.pow(10, VERIFICATION_CODE_CONFIG.CODE_LENGTH) - 1
  const code = Math.floor(Math.random() * (max - min + 1)) + min
  return code.toString()
}

/**
 * 使用 bcrypt 对验证码进行 hash
 *
 * @param code 验证码
 * @returns hash 后的字符串
 */
export async function hashVerificationCode(code: string): Promise<string> {
  try {
    const hash = await bcrypt.hash(code, VERIFICATION_CODE_CONFIG.SALT_ROUNDS)
    return hash
  } catch (error) {
    console.error('[VERIFICATION_CODE] Error hashing code:', error)
    throw new Error('Failed to hash verification code')
  }
}

/**
 * 验证验证码是否匹配 hash
 *
 * @param code 用户提交的验证码
 * @param hash 存储的 hash 值
 * @returns true 如果匹配, false 如果不匹配
 */
export async function verifyCode(code: string, hash: string): Promise<boolean> {
  try {
    const isMatch = await bcrypt.compare(code, hash)
    return isMatch
  } catch (error) {
    console.error('[VERIFICATION_CODE] Error verifying code:', error)
    return false
  }
}

/**
 * 计算验证码过期时间
 *
 * @param minutes 过期分钟数 (默认使用配置中的值)
 * @returns Date 对象表示的过期时间
 */
export function calculateExpiryTime(minutes: number = VERIFICATION_CODE_CONFIG.EXPIRY_MINUTES): Date {
  const now = new Date()
  const expiryTime = new Date(now.getTime() + minutes * 60 * 1000)
  return expiryTime
}

/**
 * 检查验证码是否已过期
 *
 * @param expiresAt 过期时间
 * @returns true 如果已过期, false 如果仍有效
 */
export function isExpired(expiresAt: Date | string): boolean {
  const expiryDate = typeof expiresAt === 'string' ? new Date(expiresAt) : expiresAt
  return expiryDate < new Date()
}
