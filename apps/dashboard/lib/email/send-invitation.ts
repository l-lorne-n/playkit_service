// 发送邀请邮件
import { resend, EMAIL_CONFIG } from './resend-client'
import { generateInvitationEmailHTML, generateInvitationEmailText } from './templates'
import type { InvitationCode } from '@playkit/db'

/**
 * 发送邀请邮件
 * @param email 收件人邮箱
 * @param invitationCode 邀请码信息
 * @returns 邮件发送结果
 */
export async function sendInvitationEmail(
  email: string,
  invitationCode: InvitationCode
): Promise<{
  success: boolean
  messageId?: string
  error?: string
}> {
  try {
    // 检查是否配置了 Resend API Key
    if (!process.env.RESEND_API_KEY) {
      console.warn('[EMAIL] RESEND_API_KEY not configured, skipping email send')
      return {
        success: false,
        error: 'RESEND_API_KEY not configured'
      }
    }

    // 生成邀请链接
    const inviteUrl = `${EMAIL_CONFIG.appUrl}/?code=${invitationCode.code}`

    // 生成邮件内容
    const html = generateInvitationEmailHTML({
      invitationCode: invitationCode.code,
      targetRole: invitationCode.target_role,
      expiresAt: invitationCode.expires_at,
      inviteUrl
    })

    const text = generateInvitationEmailText({
      invitationCode: invitationCode.code,
      targetRole: invitationCode.target_role,
      expiresAt: invitationCode.expires_at,
      inviteUrl
    })

    // 发送邮件
    const { data, error } = await resend.emails.send({
      from: EMAIL_CONFIG.from,
      to: email,
      subject: `🎉 您收到了 ${EMAIL_CONFIG.appName} 的邀请`,
      html,
      text
    })

    if (error) {
      console.error('[EMAIL] Failed to send invitation email:', error)
      return {
        success: false,
        error: error.message || 'Failed to send email'
      }
    }

    console.log(`[EMAIL] Invitation email sent successfully to ${email}, messageId: ${data?.id}`)

    return {
      success: true,
      messageId: data?.id
    }
  } catch (error) {
    console.error('[EMAIL] Error sending invitation email:', error)
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    }
  }
}

/**
 * 批量发送邀请邮件
 * @param emails 收件人邮箱列表
 * @param invitationCode 邀请码信息
 * @returns 批量发送结果
 */
export async function sendInvitationEmailBatch(
  emails: string[],
  invitationCode: InvitationCode
): Promise<{
  success: boolean
  results: Array<{ email: string; success: boolean; messageId?: string; error?: string }>
}> {
  const results = await Promise.all(
    emails.map(async (email) => {
      const result = await sendInvitationEmail(email, invitationCode)
      return {
        email,
        ...result
      }
    })
  )

  const allSuccess = results.every(r => r.success)

  return {
    success: allSuccess,
    results
  }
}
