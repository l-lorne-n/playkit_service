// Resend 邮件服务客户端
import { Resend } from 'resend'

// 创建 Resend 客户端实例
export const resend = new Resend(process.env.RESEND_API_KEY)

// 邮件发送配置
export const EMAIL_CONFIG = {
  // 发件人邮箱 - 需要在 Resend 中验证的域名
  from: process.env.RESEND_FROM_EMAIL || 'onboarding@resend.dev',
  // 应用名称
  appName: process.env.NEXT_PUBLIC_APP_NAME || 'PlayKit',
  // 应用URL
  appUrl: process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'
}
