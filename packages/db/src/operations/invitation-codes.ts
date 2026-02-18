// 邀请码系统数据库操作
import { eq, and, desc, sql as drizzleSql } from "drizzle-orm"
import { db } from "../drizzle"
import { invitation_codes, invitation_code_uses } from "../schema/schema"

export interface InvitationCode {
  id: string
  code: string
  creator_user_id: string
  target_role: 'developer' | 'maintainer' | 'administrator' | 'super_admin'
  target_contact?: string
  contact_type?: 'email' | 'phone'
  max_uses: number
  current_uses: number
  expires_at?: string
  is_active: boolean
  metadata: any
  created_at: string
  updated_at: string
}

export interface InvitationCodeUse {
  id: string
  invitation_code_id: string
  user_id: string
  user_email?: string
  user_phone?: string
  assigned_role: string
  used_at: string
  user_agent?: string
  ip_address?: string
}

// 生成邀请码
export function generateInvitationCode(): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
  let result = "INV"
  for (let i = 0; i < 7; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length))
  }
  return result
}

// 创建邀请码
export async function createInvitationCode(data: {
  creatorUserId: string
  targetRole: 'developer' | 'maintainer' | 'administrator' | 'super_admin'
  targetContact?: string
  contactType?: 'email' | 'phone'
  maxUses?: number
  expiresAt?: Date
  metadata?: any
}): Promise<InvitationCode> {
  const code = generateInvitationCode()

  const result = await db
    .insert(invitation_codes)
    .values({
      code,
      creator_user_id: data.creatorUserId,
      target_role: data.targetRole,
      target_contact: data.targetContact || null,
      contact_type: data.contactType || null,
      max_uses: data.maxUses || 1,
      expires_at: data.expiresAt ? data.expiresAt.toISOString() : null,
      metadata: data.metadata || {},
    })
    .returning()

  return result[0] as InvitationCode
}

// 验证邀请码
export async function validateInvitationCode(code: string): Promise<{
  valid: boolean
  invitation?: InvitationCode
  reason?: string
}> {
  try {
    const result = await db
      .select()
      .from(invitation_codes)
      .where(
        and(
          eq(invitation_codes.code, code),
          eq(invitation_codes.is_active, true)
        )
      )

    if (result.length === 0) {
      return { valid: false, reason: '邀请码不存在或已失效' }
    }

    const invitation = result[0] as InvitationCode

    // 检查是否过期
    if (invitation.expires_at && new Date(invitation.expires_at) < new Date()) {
      return { valid: false, reason: '邀请码已过期' }
    }

    // 检查使用次数
    if (invitation.current_uses >= invitation.max_uses) {
      return { valid: false, reason: '邀请码使用次数已达上限' }
    }

    return { valid: true, invitation }
  } catch (error) {
    console.error('验证邀请码失败:', error)
    return { valid: false, reason: '验证邀请码时发生错误' }
  }
}

// 使用邀请码
export async function useInvitationCode(data: {
  code: string
  userId: string
  userEmail?: string
  userPhone?: string
  userAgent?: string
  ipAddress?: string
}): Promise<{
  success: boolean
  assignedRole?: string
  invitation?: InvitationCode
  error?: string
}> {
  try {
    // 先验证邀请码
    const validation = await validateInvitationCode(data.code)
    if (!validation.valid || !validation.invitation) {
      return { success: false, error: validation.reason }
    }

    const invitation = validation.invitation

    // Drizzle transactions
    await db.transaction(async (tx) => {
      // 增加使用次数
      await tx
        .update(invitation_codes)
        .set({
          current_uses: drizzleSql`${invitation_codes.current_uses} + 1`,
          updated_at: drizzleSql`NOW()`,
        })
        .where(eq(invitation_codes.code, data.code))

      // 记录使用记录
      await tx
        .insert(invitation_code_uses)
        .values({
          invitation_code_id: invitation.id,
          user_id: data.userId,
          user_email: data.userEmail || null,
          user_phone: data.userPhone || null,
          assigned_role: invitation.target_role,
          user_agent: data.userAgent || null,
          ip_address: data.ipAddress || null,
        })
    })

    return {
      success: true,
      assignedRole: invitation.target_role,
      invitation
    }
  } catch (error) {
    console.error('使用邀请码失败:', error)
    return { success: false, error: '使用邀请码时发生错误' }
  }
}

// 获取邀请码列表
export async function getInvitationCodes(filters: {
  creatorUserId?: string
  isActive?: boolean
  limit?: number
  offset?: number
} = {}): Promise<InvitationCode[]> {
  const { creatorUserId, isActive, limit = 50, offset = 0 } = filters

  let query = db.select().from(invitation_codes).$dynamic()

  const conditions = []
  if (creatorUserId) {
    conditions.push(eq(invitation_codes.creator_user_id, creatorUserId))
  }
  if (isActive !== undefined) {
    conditions.push(eq(invitation_codes.is_active, isActive))
  }

  if (conditions.length > 0) {
    query = query.where(and(...conditions))
  }

  const result = await query
    .orderBy(desc(invitation_codes.created_at))
    .limit(limit)
    .offset(offset)

  return result as InvitationCode[]
}

// 禁用邀请码
export async function deactivateInvitationCode(codeId: string, adminUserId: string): Promise<void> {
  await db
    .update(invitation_codes)
    .set({
      is_active: false,
      updated_at: drizzleSql`NOW()`,
    })
    .where(eq(invitation_codes.id, codeId))

  // 记录管理员操作 - 需要导入createAdminAction
  // await createAdminAction(adminUserId, "deactivate_invitation_code", "invitation_code", codeId)
}

// 获取邀请码使用记录
export async function getInvitationCodeUses(invitationCodeId: string): Promise<InvitationCodeUse[]> {
  const result = await db
    .select()
    .from(invitation_code_uses)
    .where(eq(invitation_code_uses.invitation_code_id, invitationCodeId))
    .orderBy(desc(invitation_code_uses.used_at))

  return result as InvitationCodeUse[]
}

// 根据用户ID获取其使用的邀请码记录
export async function getUserInvitationHistory(userId: string): Promise<InvitationCodeUse[]> {
  const result = await db
    .select({
      id: invitation_code_uses.id,
      invitation_code_id: invitation_code_uses.invitation_code_id,
      user_id: invitation_code_uses.user_id,
      user_email: invitation_code_uses.user_email,
      user_phone: invitation_code_uses.user_phone,
      assigned_role: invitation_code_uses.assigned_role,
      used_at: invitation_code_uses.used_at,
      user_agent: invitation_code_uses.user_agent,
      ip_address: invitation_code_uses.ip_address,
      code: invitation_codes.code,
      creator_user_id: invitation_codes.creator_user_id,
    })
    .from(invitation_code_uses)
    .innerJoin(
      invitation_codes,
      eq(invitation_code_uses.invitation_code_id, invitation_codes.id)
    )
    .where(eq(invitation_code_uses.user_id, userId))
    .orderBy(desc(invitation_code_uses.used_at))

  return result as (InvitationCodeUse & { code: string; creator_user_id: string })[]
}