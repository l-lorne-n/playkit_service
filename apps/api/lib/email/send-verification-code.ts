/**
 * 邮件验证码发送服务
 * 使用 Resend 发送验证码邮件
 */

import { getResend, EMAIL_CONFIG } from './resend-client'
import {
  generateVerificationCodeEmailHTML,
  generateVerificationCodeEmailText,
  type VerificationCodeEmailParams
} from './templates'

export interface SendVerificationCodeEmailParams {
  to: string
  code: string
  expiryMinutes?: number
}

export interface SendVerificationCodeEmailResult {
  success: boolean
  message: string
  messageId?: string
}

/**
 * 发送验证码邮件
 *
 * @param params 邮件参数
 * @returns 发送结果
 */
export async function sendVerificationCodeEmail(
  params: SendVerificationCodeEmailParams
): Promise<SendVerificationCodeEmailResult> {
  const { to, code, expiryMinutes = 5 } = params

  // 验证邮箱格式
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  if (!emailRegex.test(to)) {
    console.error(`[EMAIL] Invalid email address: ${to}`)
    return {
      success: false,
      message: 'Invalid email address format'
    }
  }

  // 生成邮件内容
  const templateParams: VerificationCodeEmailParams = {
    code,
    expiryMinutes
  }

  const html = generateVerificationCodeEmailHTML(templateParams)
  const text = generateVerificationCodeEmailText(templateParams)

  console.log(`[EMAIL] Sending verification code to: ${to}`)

  try {
    const response = await getResend().emails.send({
      from: EMAIL_CONFIG.from,
      to: [to],
      subject: `您的验证码 - ${EMAIL_CONFIG.appName}`,
      html,
      text
    })

    if (response.error) {
      console.error(`[EMAIL] Failed to send verification code email:`, response.error)
      return {
        success: false,
        message: response.error.message || 'Failed to send email'
      }
    }

    console.log(`[EMAIL] Successfully sent verification code to ${to}, message ID: ${response.data?.id}`)
    return {
      success: true,
      message: 'Verification code email sent successfully',
      messageId: response.data?.id
    }
  } catch (error) {
    console.error(`[EMAIL] Error sending verification code email:`, error)
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Unknown error sending email'
    }
  }
}
