import { type NextRequest, NextResponse } from "next/server"
import { auth, currentUser } from "@clerk/nextjs/server"
import { validateInvitationCode } from "@/lib/database"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

// 验证邀请码 - 支持有身份验证和无身份验证两种模式
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { code } = body
    
    if (!code || typeof code !== "string") {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.INVITATION_CODE_REQUIRED), code: ERROR_CODES.INVITATION_CODE_REQUIRED }, { status: 400 })
    }

    console.log(`[SERVER] Validating invitation code: ${code}`)

    const validation = await validateInvitationCode(code)

    if (!validation.valid) {
      return NextResponse.json({
        valid: false,
        error: validation.reason
      }, { status: 400 })
    }
    
    const invitation = validation.invitation!
    
    // 检查是否有用户登录
    const { userId } = await auth()
    if (userId) {
      const user = await currentUser()
      
      // 如果邀请码指定了特定联系方式，需要验证用户身份
      if (invitation.target_contact && user) {
        let userContactMatches = false
        
        if (invitation.contact_type === 'email') {
          // 检查邮箱匹配
          const userEmail = user.emailAddresses.find(email => email.id === user.primaryEmailAddressId)?.emailAddress
          userContactMatches = userEmail === invitation.target_contact
        } else if (invitation.contact_type === 'phone') {
          // 检查手机号匹配 - 需要处理国家区号
          const userPhone = user.phoneNumbers.find(phone => phone.id === user.primaryPhoneNumberId)?.phoneNumber
          if (userPhone && invitation.target_contact) {
            // 移除国家区号进行比较，或者完全匹配
            const normalizedUserPhone = userPhone.replace(/^\+86/, '') // 移除中国区号
            const normalizedTargetPhone = invitation.target_contact.replace(/^\+86/, '')
            userContactMatches = normalizedUserPhone === normalizedTargetPhone || userPhone === invitation.target_contact
          }
        }
        
        if (!userContactMatches) {
          return NextResponse.json({
            valid: false,
            error: `此邀请码仅限 ${invitation.contact_type === 'email' ? '邮箱' : '手机号'} ${invitation.target_contact} 使用`
          }, { status: 403 })
        }
      }
    }
    
    // 只返回必要的信息，不泄露敏感数据
    return NextResponse.json({
      valid: true,
      targetRole: validation.invitation?.target_role,
      maxUses: validation.invitation?.max_uses,
      currentUses: validation.invitation?.current_uses,
      expiresAt: validation.invitation?.expires_at,
      requiresSpecificContact: !!invitation.target_contact,
      contactType: invitation.contact_type
    })
  } catch (error) {
    console.error("[SERVER] Failed to validate invitation code:", error)
    await captureApiError(error, "/api/invitation-codes/validate", "POST")
    return NextResponse.json({ error: getErrorMessage(ERROR_CODES.INVITATION_CODE_VALIDATION_ERROR), code: ERROR_CODES.INVITATION_CODE_VALIDATION_ERROR }, { status: 500 })
  }
}