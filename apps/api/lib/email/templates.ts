// 邮件模板
import { EMAIL_CONFIG } from './resend-client'
import { formatDbTimestamp } from '@/lib/date-utils'

/**
 * 邀请邮件模板参数
 */
export interface InvitationEmailParams {
  invitationCode: string
  targetRole: string
  expiresAt?: string
  inviteUrl: string
}

/**
 * 角色显示名称映射
 */
const roleDisplayNames: Record<string, string> = {
  developer: '开发者',
  maintainer: '维护者',
  administrator: '管理员',
  super_admin: '超级管理员'
}

/**
 * 生成邀请邮件 HTML 内容 (shadcn 优化版)
 *
 * 更改日志:
 * 1.  **字体:** 切换到更通用的系统字体栈。
 * 2.  **颜色:** 移除渐变色和亮蓝色。使用更中性、更接近 shadcn 默认的色调。
 * - 主色调(按钮/强调): #18181b (shadcn zinc-900)
 * - 背景: #f4f4f5 (shadcn zinc-100)
 * - 边框: #e4e4e7 (shadcn zinc-200)
 * - 正文文本: #3f3f46 (shadcn zinc-700)
 * - 次要文本: #71717a (shadcn zinc-500)
 * 3.  **阴影/渐变:** 移除了 `box-shadow` 和 `linear-gradient` (邮件客户端兼容性差)，
 * 改用 `border` 和纯色背景。
 * 4.  **布局:** 头部更加简洁，去掉了彩色背景，使其与卡片融为一体。
 */
export function generateInvitationEmailHTML(params: InvitationEmailParams): string {
  const { invitationCode, targetRole, expiresAt, inviteUrl } = params;
  const roleDisplayName = roleDisplayNames[targetRole] || targetRole;

  // 格式化过期时间
  const expiresText = expiresAt
    ? `<p style="color: #71717a; font-size: 14px; margin-top: 20px; text-align: center;">
         此邀请码将于 <strong>${formatDbTimestamp(expiresAt, 'zh-CN')}</strong> 过期
       </p>`
    : '';

  return `
<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>邀请加入 ${EMAIL_CONFIG.appName}</title>
</head>
<body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', 'Helvetica Neue', Arial, sans-serif; background-color: #f4f4f5; width: 100%;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f4f4f5; padding: 40px 20px;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" style="background-color: #ffffff; border: 1px solid #e4e4e7; border-radius: 8px; max-width: 600px;">
          <tr>
            <td style="padding: 40px 40px 30px; text-align: center;">
              <h1 style="color: #18181b; margin: 0; font-size: 28px; font-weight: 600;">
                邀请您体验PlayKit
              </h1>
              <p style="color: #18181b; margin: 4px 0 0; font-size: 28px; font-weight: 600;">
                ${EMAIL_CONFIG.appName}
              </p>
            </td>
          </tr>

          <tr>
            <td style="padding: 0 40px 40px;">
              <p style="color: #3f3f46; font-size: 16px; line-height: 1.6; margin: 0 0 20px;">
                您好！
              </p>

              <p style="color: #3f3f46; font-size: 16px; line-height: 1.6; margin: 0 0 20px;">
                我是PlayKit.ai的制作人，感谢您对PlayKit感兴趣！我们已为您生成了内测资格邀请。
              </p>
              ${targetRole !== 'developer' ? `
              <p style="color: #3f3f46; font-size: 16px; line-height: 1.6; margin: 0 0 20px;">
                您已被邀请加入 <strong>${EMAIL_CONFIG.appName}</strong>，您的目标角色是 <strong style="color: #18181b;">${roleDisplayName}</strong>。
              </p>
              ` : ''}

              <div style="background-color: #f4f4f5; border: 1px solid #e4e4e7; padding: 20px; border-radius: 6px; margin: 30px 0; text-align: center;">
                <p style="color: #71717a; font-size: 14px; margin: 0 0 8px;">您的邀请码：</p>
                <p style="color: #18181b; font-size: 24px; font-weight: bold; margin: 0; letter-spacing: 2px; font-family: 'Courier New', Courier, monospace;">
                  ${invitationCode}
                </p>
              </div>

              ${expiresText}

              <div style="text-align: center; margin: 40px 0;">
                <a href="${inviteUrl}"
                   style="display: inline-block; padding: 14px 32px; background-color: #18181b; color: #ffffff; text-decoration: none; border-radius: 6px; font-size: 16px; font-weight: 600;">
                  接受邀请
                </a>
              </div>

              <p style="color: #71717a; font-size: 14px; line-height: 1.6; margin: 30px 0 0; text-align: center;">
                或者，您也可以手动访问注册页面，注册后输入邀请码：<br>
                <a href="${EMAIL_CONFIG.appUrl}/sign-up" style="color: #18181b; text-decoration: underline;">
                  ${EMAIL_CONFIG.appUrl}/sign-up
                </a>
              </p>
            </td>
          </tr>

          <tr>
            <td style="padding: 30px 40px; background-color: #f4f4f5; border-radius: 0 0 8px 8px; border-top: 1px solid #e4e4e7;">
              <p style="color: #9ca3af; font-size: 12px; line-height: 1.6; margin: 0; text-align: center;">
                这是一封系统自动发送的邮件，请勿直接回复。<br>
                如有疑问，请联系系统管理员。
              </p>
              <p style="color: #9ca3af; font-size: 12px; margin: 10px 0 0; text-align: center;">
                © ${new Date().getFullYear()} ${EMAIL_CONFIG.appName}. All rights reserved.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();
}

/**
 * 生成邀请邮件纯文本内容
 */
export function generateInvitationEmailText(params: InvitationEmailParams): string {
  const { invitationCode, targetRole, expiresAt, inviteUrl } = params
  const roleDisplayName = roleDisplayNames[targetRole] || targetRole

  const expiresText = expiresAt
    ? `\n\n⏰ 此邀请码将于 ${formatDbTimestamp(expiresAt, 'zh-CN')} 过期`
    : ''

  return `
您好！

您已被邀请加入 ${EMAIL_CONFIG.appName}，您的目标角色是 ${roleDisplayName}。

您的邀请码：${invitationCode}
${expiresText}

请点击以下链接使用邀请码：
${inviteUrl}

或者，您也可以手动访问注册页面并输入邀请码：
${EMAIL_CONFIG.appUrl}/register

这是一封系统自动发送的邮件，请勿直接回复。
如有疑问，请联系系统管理员。

© ${new Date().getFullYear()} ${EMAIL_CONFIG.appName}. All rights reserved.
  `.trim()
}

/**
 * 验证码邮件模板参数
 */
export interface VerificationCodeEmailParams {
  code: string
  expiryMinutes?: number
}

/**
 * 生成验证码邮件 HTML 内容
 */
export function generateVerificationCodeEmailHTML(params: VerificationCodeEmailParams): string {
  const { code, expiryMinutes = 5 } = params;

  return `
<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>您的验证码是${code} - ${EMAIL_CONFIG.appName}</title>
</head>
<body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', 'Helvetica Neue', Arial, sans-serif; background-color: #f4f4f5; width: 100%;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f4f4f5; padding: 40px 20px;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" style="background-color: #ffffff; border: 1px solid #e4e4e7; border-radius: 8px; max-width: 600px;">
          <tr>
            <td style="padding: 40px 40px 30px; text-align: center;">
              <h1 style="color: #18181b; margin: 0; font-size: 28px; font-weight: 600;">
                ${EMAIL_CONFIG.appName}
              </h1>
              <p style="color: #71717a; margin: 8px 0 0; font-size: 16px;">
                邮箱验证
              </p>
            </td>
          </tr>

          <tr>
            <td style="padding: 0 40px 40px;">
              <p style="color: #3f3f46; font-size: 16px; line-height: 1.6; margin: 0 0 20px;">
                您好！
              </p>

              <p style="color: #3f3f46; font-size: 16px; line-height: 1.6; margin: 0 0 20px;">
                您正在使用邮箱验证码登录 <strong>${EMAIL_CONFIG.appName}</strong>。
              </p>

              <div style="background-color: #f4f4f5; border: 1px solid #e4e4e7; padding: 20px; border-radius: 6px; margin: 30px 0; text-align: center;">
                <p style="color: #71717a; font-size: 14px; margin: 0 0 8px;">您的验证码：</p>
                <p style="color: #18181b; font-size: 32px; font-weight: bold; margin: 0; letter-spacing: 8px; font-family: 'Courier New', Courier, monospace;">
                  ${code}
                </p>
              </div>

              <p style="color: #71717a; font-size: 14px; line-height: 1.6; margin: 20px 0;">
                <strong>⏰ 验证码有效期：</strong>${expiryMinutes} 分钟<br>
                <strong>🔒 安全提示：</strong>请勿将此验证码分享给任何人
              </p>

              <div style="background-color: #fef3c7; border: 1px solid #fbbf24; padding: 15px; border-radius: 6px; margin: 30px 0;">
                <p style="color: #92400e; font-size: 14px; line-height: 1.6; margin: 0;">
                  <strong>⚠️ 重要提示：</strong><br>
                  如果您没有请求此验证码，请忽略此邮件。您的账户仍然安全。
                </p>
              </div>
            </td>
          </tr>

          <tr>
            <td style="padding: 30px 40px; background-color: #f4f4f5; border-radius: 0 0 8px 8px; border-top: 1px solid #e4e4e7;">
              <p style="color: #9ca3af; font-size: 12px; line-height: 1.6; margin: 0; text-align: center;">
                这是一封系统自动发送的邮件，请勿直接回复。<br>
                如有疑问，请联系系统管理员。
              </p>
              <p style="color: #9ca3af; font-size: 12px; margin: 10px 0 0; text-align: center;">
                © ${new Date().getFullYear()} ${EMAIL_CONFIG.appName}. All rights reserved.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();
}

/**
 * 生成验证码邮件纯文本内容
 */
export function generateVerificationCodeEmailText(params: VerificationCodeEmailParams): string {
  const { code, expiryMinutes = 5 } = params;

  return `
您好！

您正在使用邮箱验证码登录 ${EMAIL_CONFIG.appName}。

您的验证码：${code}

⏰ 验证码有效期：${expiryMinutes} 分钟
🔒 安全提示：请勿将此验证码分享给任何人

⚠️ 重要提示：
如果您没有请求此验证码，请忽略此邮件。您的账户仍然安全。

这是一封系统自动发送的邮件，请勿直接回复。
如有疑问，请联系系统管理员。

© ${new Date().getFullYear()} ${EMAIL_CONFIG.appName}. All rights reserved.
  `.trim();
}
