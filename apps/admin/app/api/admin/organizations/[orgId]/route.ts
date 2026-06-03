/**
 * /api/admin/organizations/[orgId]
 *
 * GET - 获取组织详情（成员、钱包、游戏）
 * PUT - 更新组织配置（max_overdraft_usd）
 */

import { type NextRequest, NextResponse } from "next/server"
import { createClerkClient } from "@clerk/backend"
import { requirePlatformRole } from "@playkit/auth/server"
import { getOwnerFullSummary } from "@playkit/db"
import { getWallet, updateMaxOverdraft, ensureWallet, createAdminAction } from "@playkit/db"
import { getGamesByOwner } from "@playkit/db"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

const clerkClient = createClerkClient({
  secretKey: process.env.CLERK_SECRET_KEY!
})

interface OrganizationMember {
  userId: string
  email: string | null
  firstName: string | null
  lastName: string | null
  imageUrl: string | null
  role: string
  createdAt: number
}

interface OrganizationGame {
  id: string
  name: string
  description: string | null | undefined
  icon: string | null | undefined
  createdAt: string
  createdBy: string
}

interface OrganizationDetailResponse {
  id: string
  name: string
  slug: string | null
  imageUrl: string | null
  createdAt: number
  wallet: {
    id: string
    balance: number
    maxOverdraft: number
    totalRecharged: number
    totalConsumed: number
    isActive: boolean
  } | null
  members: OrganizationMember[]
  games: OrganizationGame[]
  gamesCount: number
  membersCount: number
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ orgId: string }> }
) {
  try {
    await requirePlatformRole(["administrator", "super_admin", "creator"])

    const { orgId } = await params

    if (!orgId) {
      return NextResponse.json(
        { error: "Organization ID is required", code: ERROR_CODES.MISSING_PARAMS },
        { status: 400 }
      )
    }

    // 1. 获取组织基本信息
    let org
    try {
      org = await clerkClient.organizations.getOrganization({ organizationId: orgId })
    } catch (e) {
      return NextResponse.json(
        { error: "Organization not found", code: ERROR_CODES.GAME_NOT_FOUND },
        { status: 404 }
      )
    }

    // 2. 获取组织钱包信息
    const wallet = await getWallet(orgId)

    // 3. 获取组织成员列表
    const membershipsResponse = await clerkClient.organizations.getOrganizationMembershipList({
      organizationId: orgId,
      limit: 100
    })

    const members: OrganizationMember[] = await Promise.all(
      membershipsResponse.data.map(async (membership) => {
        // 获取用户详细信息
        let userInfo = {
          email: null as string | null,
          firstName: null as string | null,
          lastName: null as string | null,
          imageUrl: null as string | null
        }

        try {
          const user = await clerkClient.users.getUser(membership.publicUserData?.userId || "")
          userInfo = {
            email: user.emailAddresses[0]?.emailAddress || null,
            firstName: user.firstName,
            lastName: user.lastName,
            imageUrl: user.imageUrl
          }
        } catch (e) {
          console.error(`Failed to get user info for ${membership.publicUserData?.userId}:`, e)
        }

        return {
          userId: membership.publicUserData?.userId || "",
          email: userInfo.email,
          firstName: userInfo.firstName,
          lastName: userInfo.lastName,
          imageUrl: userInfo.imageUrl,
          role: membership.role,
          createdAt: membership.createdAt
        }
      })
    )

    // 4. 获取组织游戏列表
    const gamesData = await getGamesByOwner(orgId)
    const games: OrganizationGame[] = gamesData.map(game => ({
      id: game.id,
      name: game.name,
      description: game.description,
      icon: game.icon,
      createdAt: game.created_at,
      createdBy: game.created_by || game.user_id
    }))

    const response: OrganizationDetailResponse = {
      id: org.id,
      name: org.name,
      slug: org.slug,
      imageUrl: org.imageUrl,
      createdAt: org.createdAt,
      wallet: wallet ? {
        id: wallet.id,
        balance: wallet.balance_usd,
        maxOverdraft: wallet.max_overdraft_usd,
        totalRecharged: wallet.total_recharged_usd,
        totalConsumed: wallet.total_consumed_usd,
        isActive: wallet.is_active
      } : null,
      members,
      games,
      gamesCount: games.length,
      membersCount: membershipsResponse.totalCount || members.length
    }

    return NextResponse.json(response)
  } catch (error) {
    console.error("[API] Error fetching organization:", error)

    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.PERMISSION_DENIED), code: ERROR_CODES.PERMISSION_DENIED },
        { status: 403 }
      )
    }

    await captureApiError(error, "/api/admin/organizations/[orgId]", "GET")
    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR), code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ orgId: string }> }
) {
  try {
    // 只有 super_admin 和 creator 可以修改透支额度
    const { userId: adminUserId, userRole: adminRole } = await requirePlatformRole(["super_admin", "creator"])

    const { orgId } = await params
    const body = await request.json()
    const { maxOverdraft } = body

    if (!orgId) {
      return NextResponse.json(
        { error: "Organization ID is required", code: ERROR_CODES.MISSING_PARAMS },
        { status: 400 }
      )
    }

    if (typeof maxOverdraft !== "number" || maxOverdraft < 0) {
      return NextResponse.json(
        { error: "Invalid max overdraft value", code: ERROR_CODES.INVALID_ACTION },
        { status: 400 }
      )
    }

    // 验证组织存在
    try {
      await clerkClient.organizations.getOrganization({ organizationId: orgId })
    } catch (e) {
      return NextResponse.json(
        { error: "Organization not found", code: ERROR_CODES.GAME_NOT_FOUND },
        { status: 404 }
      )
    }

    // 确保钱包存在
    await ensureWallet(orgId)

    // 更新透支额度
    const wallet = await updateMaxOverdraft(orgId, maxOverdraft)

    await createAdminAction(adminUserId, "org_overdraft_update", "organization", orgId, {
      actorRole: adminRole,
      maxOverdraftUsd: maxOverdraft,
    })

    return NextResponse.json({
      success: true,
      wallet: {
        id: wallet.id,
        balance: wallet.balance_usd,
        maxOverdraft: wallet.max_overdraft_usd,
        isActive: wallet.is_active
      }
    })
  } catch (error) {
    console.error("[API] Error updating organization:", error)

    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.PERMISSION_DENIED), code: ERROR_CODES.PERMISSION_DENIED },
        { status: 403 }
      )
    }

    await captureApiError(error, "/api/admin/organizations/[orgId]", "PUT")
    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR), code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}
