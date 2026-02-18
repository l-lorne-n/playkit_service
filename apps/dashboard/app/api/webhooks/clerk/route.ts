import { type NextRequest, NextResponse } from "next/server"
import { Webhook } from "svix"
import { createClerkClient } from "@clerk/nextjs/server"
import { syncUserRoleToCache, createAdminAction, createDeveloperAccount, getDeveloperAccount, useInvitationCode, getUserInvitationHistory, ensureUser, revokeTokensByCreator } from "@/lib/database"
import { revokeRefreshTokensByCreator } from "@playkit/db"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

const webhookSecret = process.env.CLERK_WEBHOOK_SECRET

if (!webhookSecret) {
  throw new Error("Please add CLERK_WEBHOOK_SECRET from Clerk Dashboard to .env or .env.local")
}

const clerkClient = createClerkClient({
  secretKey: process.env.CLERK_SECRET_KEY,
})

/**
 * 检测邮箱是否为教育邮箱
 * 支持的格式：
 * - .edu (美国等国家)
 * - .edu.xx (如 .edu.cn, .edu.hk 等)
 * - .ac.uk (英国)
 * - .ac.jp (日本)
 * - .ac.kr (韩国)
 * - 其他 .ac.xx 格式
 */
function isEducationalEmail(email: string): boolean {
  if (!email) return false

  const emailLower = email.toLowerCase()

  // 教育邮箱的常见模式
  const eduPatterns = [
    /\.edu$/,                    // .edu
    /\.edu\.[a-z]{2,}$/,        // .edu.cn, .edu.hk, .edu.tw, etc.
    /\.ac\.[a-z]{2,}$/,         // .ac.uk, .ac.jp, .ac.kr, etc.
    /\.edu\.[a-z]{2}\.[a-z]{2}$/, // .edu.au, etc. (某些国家可能使用)
  ]

  return eduPatterns.some(pattern => pattern.test(emailLower))
}

interface ClerkWebhookEvent {
  type: string
  object: string
  data: {
    id: string
    email_addresses: Array<{
      email_address: string
      id: string
      verification?: {
        status: string
        strategy?: string
      }
    }>
    phone_numbers?: Array<{
      phone_number: string
      id: string
    }>
    first_name?: string
    last_name?: string
    public_metadata?: {
      role?: string
      invitation_code?: string
    }
    created_at: number
    updated_at?: number
  }
}

export async function POST(request: NextRequest) {
  try {
    const payload = await request.text()
    
    // 🔐 验证webhook签名
    const headerPayload = {
      "svix-id": request.headers.get("svix-id")!,
      "svix-timestamp": request.headers.get("svix-timestamp")!,
      "svix-signature": request.headers.get("svix-signature")!,
    }

    const webhook = new Webhook(webhookSecret!)
    const event = webhook.verify(payload, headerPayload) as ClerkWebhookEvent
    
    console.log(`[WEBHOOK] Received Clerk event: ${event.type}`)

    // 处理用户创建和更新事件
    if (event.type === "user.created" || event.type === "user.updated") {
      const { id: userId, public_metadata, email_addresses, phone_numbers, first_name, last_name } = event.data
      let userRole = public_metadata?.role || "player"
      const invitationCode = public_metadata?.invitation_code
      const userEmail = email_addresses?.[0]?.email_address
      const userPhone = phone_numbers?.[0]?.phone_number
      const userName = `${first_name || ""} ${last_name || ""}`.trim() || userEmail || "Unknown"

      // 🎓 教育邮箱升级逻辑已改为手动提交
      // 用户需要在前端页面提交学校信息后才能升级
      // 不再自动升级
      let isEduEmailUpgrade = false
      
      // 🎟️ 处理邀请码逻辑（仅在用户创建时）
      if (event.type === "user.created" && invitationCode) {
        console.log(`[WEBHOOK] User ${userId} registered with invitation code: ${invitationCode}`)
        
        try {
          const invitationResult = await useInvitationCode({
            code: invitationCode,
            userId,
            userEmail,
            userPhone,
            userAgent: request.headers.get("user-agent") || undefined,
            ipAddress: request.headers.get("x-forwarded-for")?.split(",")[0] || 
                       request.headers.get("x-real-ip") || undefined
          })
          
          if (invitationResult.success && invitationResult.assignedRole) {
            userRole = invitationResult.assignedRole
            console.log(`[WEBHOOK] Invitation code ${invitationCode} used successfully, assigned role: ${userRole}`)
            
            // 记录邀请码使用
            await createAdminAction(
              invitationResult.invitation?.creator_user_id || "system",
              "invitation_code_used",
              "invitation",
              invitationCode,
              {
                user: {
                  id: userId,
                  email: userEmail,
                  phone: userPhone,
                  name: userName
                },
                assignedRole: userRole,
                invitationCodeId: invitationResult.invitation?.id
              }
            )
          } else {
            console.error(`[WEBHOOK] Failed to use invitation code ${invitationCode}:`, invitationResult.error)
            // 邀请码无效时，用户仍然可以注册但保持player角色
          }
        } catch (error) {
          console.error(`[WEBHOOK] Error processing invitation code ${invitationCode}:`, error)
          // 不阻止用户注册，但记录错误
        }
      }

      const eventAction = event.type === "user.created" ? "创建" : "更新"
      console.log(`[WEBHOOK] User ${eventAction}: ${userId}, role: ${userRole}, email: ${userEmail}`)

      // 🔄 检查是否需要更新 Clerk 元数据
      // 只在角色变化时更新，避免触发无限循环的 webhook
      const currentRoleInClerk = public_metadata?.role || "player"
      if (currentRoleInClerk !== userRole) {
        try {
          await clerkClient.users.updateUserMetadata(userId, {
            publicMetadata: {
              role: userRole === "player" ? undefined : userRole
            }
          })
          console.log(`[WEBHOOK] Updated Clerk metadata with role: ${userRole} (was: ${currentRoleInClerk})`)
        } catch (clerkError) {
          console.error(`[WEBHOOK] Failed to update Clerk metadata for user ${userId}:`, clerkError)
          // 记录错误但不阻止webhook处理，因为角色已经在本地确定
        }
      }

      // 🔄 自动同步角色到缓存
      try {
        await syncUserRoleToCache(userId, userRole)
        console.log(`[WEBHOOK] Successfully synced user ${userId} to role cache with role: ${userRole}`)
      } catch (cacheError) {
        console.error(`[WEBHOOK] Failed to sync user ${userId} to role cache:`, cacheError)
        // 缓存同步失败不应该阻止webhook处理
      }

      // 👤 确保用户记录存在于 users 表
      try {
        await ensureUser(userId)
        console.log(`[WEBHOOK] Ensured user record exists for ${userId}`)
      } catch (userError) {
        console.error(`[WEBHOOK] Failed to ensure user record for ${userId}:`, userError)
        // 用户记录创建失败不应该阻止webhook处理
      }

      // 🎯 检查是否需要创建开发者账户
      const isDeveloperOrAbove = ['developer', 'maintainer', 'administrator', 'super_admin', 'creator'].includes(userRole)
      if (isDeveloperOrAbove) {
        try {
          console.log(`[WEBHOOK] User ${userId} has developer+ role (${userRole}), checking/creating developer account`)
          
          // 检查是否已有开发者账户
          const existingAccount = await getDeveloperAccount(userId)
          if (!existingAccount) {
            // 创建开发者账户
            const newAccount = await createDeveloperAccount(userId)
            console.log(`[WEBHOOK] Created developer account for invited user ${userId}:`, newAccount.id)
          } else {
            console.log(`[WEBHOOK] Developer account already exists for user ${userId}:`, existingAccount.id)
          }
        } catch (error) {
          console.error(`[WEBHOOK] Failed to create developer account for user ${userId}:`, error)
          // 不阻止webhook处理，只记录错误
        }
      }

      // 📝 记录用户事件（创建或角色更新）
      if (userRole !== "player") {
        try {
          const actionType = event.type === "user.created" ? "user_signup_with_role" : "user_role_updated_via_clerk"
          const source = isEduEmailUpgrade
            ? "educational_email"
            : (event.type === "user.created" ? "invitation" : "clerk_update")

          await createAdminAction(
            "system", // 系统自动记录
            actionType,
            "user",
            userId,
            {
              user: {
                id: userId,
                email: userEmail,
                name: userName
              },
              role: userRole,
              eventType: event.type,
              source,
              isEducationalEmail: isEduEmailUpgrade,
              timestamp: event.data.updated_at || event.data.created_at
            }
          )
          console.log(`[WEBHOOK] Recorded admin action for user ${event.type} with role: ${userRole}${isEduEmailUpgrade ? " (educational email upgrade)" : ""}`)
        } catch (actionError) {
          console.error(`[WEBHOOK] Failed to record admin action:`, actionError)
        }
      }

      return NextResponse.json({ 
        success: true, 
        eventType: event.type,
        message: `User ${eventAction} processed successfully: ${userId} with role: ${userRole}` 
      })
    }

    // 处理SMS创建事件
    if (event.type === "sms.created") {
      console.log(`[WEBHOOK] Processing SMS created event`)

      try {
        const smsData = event.data as any
        const { to_phone_number, data: messageData, user_id } = smsData
        const { otp_code } = messageData || {}

        console.log(`[WEBHOOK] SMS details - Phone: ${to_phone_number}, User: ${user_id}, OTP: ${otp_code}`)

        // 检查是否为中国大陆手机号 (+86)
        if (to_phone_number && to_phone_number.startsWith('+86') && otp_code) {
          const cleanPhoneNumber = to_phone_number.slice(3) // 去除+86前缀
          const smsApiUrl = `https://push.spug.cc/send/BYEgRjnP3D8w5x7o?code=${otp_code}&targets=${cleanPhoneNumber}`

          console.log(`[WEBHOOK] Sending SMS to China number: ${cleanPhoneNumber}`)

          const smsResponse = await fetch(smsApiUrl, {
            method: 'GET',
            headers: {
              'User-Agent': 'PlayKit-SMS-Service/1.0'
            }
          })

          if (smsResponse.ok) {
            console.log(`[WEBHOOK] Successfully sent SMS to ${cleanPhoneNumber}`)
            return NextResponse.json({
              success: true,
              message: "SMS sent successfully via custom service",
              phoneNumber: to_phone_number,
              region: "china"
            })
          } else {
            console.error(`[WEBHOOK] Failed to send SMS: HTTP ${smsResponse.status}`)
            return NextResponse.json({
              success: false,
              message: "Failed to send SMS via custom service"
            }, { status: 500 })
          }
        } else {
          // 非中国大陆地区的手机号，或缺少必要数据
          console.log(`[WEBHOOK] Non-China phone number or missing data: ${to_phone_number}`)
          return NextResponse.json({
            success: true,
            message: "Non-China phone number, no custom SMS processing",
            phoneNumber: to_phone_number || "unknown",
            region: "other"
          })
        }
      } catch (error) {
        console.error(`[WEBHOOK] Error processing SMS event:`, error)
        await captureApiError(error, "/api/webhooks/clerk", "POST", { eventType: "sms.created" })
        return NextResponse.json({
          success: false,
          message: "Error processing SMS event"
        }, { status: 500 })
      }
    }

    // 处理组织成员删除事件 - 吊销该成员在组织内创建的所有Token
    if (event.type === "organizationMembership.deleted") {
      try {
        const membershipData = event.data as any
        const orgId = membershipData.organization?.id
        const userId = membershipData.public_user_data?.user_id

        if (!orgId || !userId) {
          console.error("[WEBHOOK] Missing orgId or userId in organizationMembership.deleted event")
          return NextResponse.json({
            success: false,
            message: "Missing organization or user data"
          }, { status: 400 })
        }

        console.log(`[WEBHOOK] Member ${userId} left organization ${orgId}, revoking tokens`)

        // Revoke all tokens created by this member in the organization
        const revokedTokens = await revokeTokensByCreator(orgId, userId)
        const revokedRefreshTokens = await revokeRefreshTokensByCreator(orgId, userId)

        // Record the action for audit
        await createAdminAction(
          "system",
          "member_left_org_tokens_revoked",
          "organization",
          orgId,
          {
            member_user_id: userId,
            revoked_tokens_count: revokedTokens,
            revoked_refresh_tokens_count: revokedRefreshTokens,
            timestamp: new Date().toISOString()
          }
        )

        console.log(`[WEBHOOK] Revoked ${revokedTokens} tokens and ${revokedRefreshTokens} refresh tokens for member ${userId} leaving org ${orgId}`)

        return NextResponse.json({
          success: true,
          eventType: event.type,
          message: `Member leave processed: revoked ${revokedTokens} tokens and ${revokedRefreshTokens} refresh tokens`
        })
      } catch (error) {
        console.error("[WEBHOOK] Error processing organizationMembership.deleted:", error)
        await captureApiError(error, "/api/webhooks/clerk", "POST", { eventType: "organizationMembership.deleted" })
        return NextResponse.json({
          success: false,
          message: "Error processing member leave event"
        }, { status: 500 })
      }
    }

    // 其他事件类型的处理可以在这里添加
    console.log(`[WEBHOOK] Event type ${event.type} not handled`)
    return NextResponse.json({ success: true, message: "Event received but not processed" })

  } catch (error) {
    console.error("[WEBHOOK] Error processing Clerk webhook:", error)
    
    if (error instanceof Error) {
      if (error.message.includes("Invalid signature")) {
        return NextResponse.json({ error: getErrorMessage(ERROR_CODES.WEBHOOK_INVALID_SIGNATURE), code: ERROR_CODES.WEBHOOK_INVALID_SIGNATURE }, { status: 400 })
      }
    }

    await captureApiError(error, "/api/webhooks/clerk", "POST")
    return NextResponse.json({ error: getErrorMessage(ERROR_CODES.WEBHOOK_PROCESSING_FAILED), code: ERROR_CODES.WEBHOOK_PROCESSING_FAILED }, { status: 500 })
  }
}

// 健康检查
export async function GET() {
  return NextResponse.json({ 
    status: "ok", 
    message: "Clerk webhook endpoint is active",
    timestamp: new Date().toISOString()
  })
}