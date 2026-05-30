/**
 * GET /api/admin/users/[userId]/organizations
 *
 * 获取用户所属的所有组织（包括 personal workspace）
 * 用于管理员后台用户详情页面
 */

import { type NextRequest, NextResponse } from "next/server"
import { createClerkClient } from "@clerk/backend"
import { requirePlatformRole } from "@playkit/auth/server"
import { getOwnerFullSummary } from "@playkit/db"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

const clerkClient = createClerkClient({
  secretKey: process.env.CLERK_SECRET_KEY!
})

interface OrganizationInfo {
  id: string
  name: string
  slug: string | null
  imageUrl: string | null
  role: string
  walletBalance: number
  maxOverdraft: number
  gamesCount: number
  membersCount: number
}

interface UserOrganizationsResponse {
  personalWorkspace: {
    ownerId: string
    walletBalance: number
    maxOverdraft: number
    gamesCount: number
    isWalletActive: boolean
  }
  organizations: OrganizationInfo[]
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  try {
    await requirePlatformRole(["administrator", "super_admin", "creator"])

    const { userId } = await params

    if (!userId) {
      return NextResponse.json(
        { error: "User ID is required", code: ERROR_CODES.USER_ID_REQUIRED },
        { status: 400 }
      )
    }

    // 1. 获取用户的 personal workspace 信息
    const personalSummary = await getOwnerFullSummary(userId)

    // 2. 获取用户的组织成员资格
    const memberships = await clerkClient.users.getOrganizationMembershipList({
      userId
    })

    // 3. 获取每个组织的详细信息
    const organizations: OrganizationInfo[] = await Promise.all(
      memberships.data.map(async (membership) => {
        const org = membership.organization
        const orgId = org.id

        // 获取组织的钱包和游戏信息
        const orgSummary = await getOwnerFullSummary(orgId)

        // 获取组织成员数
        let membersCount = 0
        try {
          const orgMemberships = await clerkClient.organizations.getOrganizationMembershipList({
            organizationId: orgId,
            limit: 1  // 只需要总数
          })
          membersCount = orgMemberships.totalCount || 0
        } catch (e) {
          console.error(`Failed to get members count for org ${orgId}:`, e)
        }

        return {
          id: orgId,
          name: org.name,
          slug: org.slug,
          imageUrl: org.imageUrl,
          role: membership.role,
          walletBalance: orgSummary.walletBalance,
          maxOverdraft: orgSummary.maxOverdraft,
          gamesCount: orgSummary.gamesCount,
          membersCount
        }
      })
    )

    const response: UserOrganizationsResponse = {
      personalWorkspace: {
        ownerId: userId,
        walletBalance: personalSummary.walletBalance,
        maxOverdraft: personalSummary.maxOverdraft,
        gamesCount: personalSummary.gamesCount,
        isWalletActive: personalSummary.isWalletActive
      },
      organizations
    }

    return NextResponse.json(response)
  } catch (error) {
    console.error("[API] Error fetching user organizations:", error)

    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.PERMISSION_DENIED), code: ERROR_CODES.PERMISSION_DENIED },
        { status: 403 }
      )
    }

    await captureApiError(error, "/api/admin/users/[userId]/organizations", "GET")
    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR), code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}
