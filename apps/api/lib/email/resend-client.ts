// Resend 邮件服务客户端
import { Resend } from 'resend'

// Lazily create client — Resend constructor throws if API key is missing,
// which would break the build. Defer until first actual use.
let _resend: Resend | null = null
export function getResend(): Resend {
  if (!_resend) {
    _resend = new Resend(process.env.RESEND_API_KEY)
  }
  return _resend
}

// 邮件发送配置
export const EMAIL_CONFIG = {
  // 发件人邮箱 - 需要在 Resend 中验证的域名
  from: process.env.RESEND_FROM_EMAIL || 'onboarding@resend.dev',
  // 应用名称
  appName: 'PlayKit',
  // 应用URL
  appUrl: process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'
}
