/**
 * GET /api/admin/organizations
 *
 * 列出/搜索所有组织
 * 用于管理员后台组织管理模块
 */

import { type NextRequest, NextResponse } from "next/server"
import { createClerkClient } from "@clerk/backend"
import { requirePlatformRole } from "@playkit/auth/server"
import { getOwnerSummariesBatch } from "@playkit/db"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

const clerkClient = createClerkClient({
  secretKey: process.env.CLERK_SECRET_KEY!
})

interface OrganizationListItem {
  id: string
  name: string
  slug: string | null
  imageUrl: string | null
  createdAt: number
  membersCount: number
  walletBalance: number
  maxOverdraft: number
  gamesCount: number
}

interface OrganizationsListResponse {
  organizations: OrganizationListItem[]
  totalCount: number
  hasMore: boolean
}

export async function GET(request: NextRequest) {
  try {
    await requirePlatformRole(["administrator", "super_admin", "creator"])

    const { searchParams } = new URL(request.url)
    const search = searchParams.get("search") || ""
    const page = parseInt(searchParams.get("page") || "1")
    const limit = parseInt(searchParams.get("limit") || "20")
    const offset = (page - 1) * limit

    // 使用 Clerk Backend API 获取组织列表
    const orgsResponse = await clerkClient.organizations.getOrganizationList({
      query: search || undefined,
      limit,
      offset
    })

    const orgs = orgsResponse.data
    const totalCount = orgsResponse.totalCount || 0

    // 批量获取组织的钱包和游戏信息
    const orgIds = orgs.map(org => org.id)
    const summaries = await getOwnerSummariesBatch(orgIds)

    // 获取每个组织的成员数
    const organizations: OrganizationListItem[] = await Promise.all(
      orgs.map(async (org) => {
        const summary = summaries.get(org.id)

        // 获取成员数
        let membersCount = 0
        try {
          const memberships = await clerkClient.organizations.getOrganizationMembershipList({
            organizationId: org.id,
            limit: 1
          })
          membersCount = memberships.totalCount || 0
        } catch (e) {
          console.error(`Failed to get members count for org ${org.id}:`, e)
        }

        return {
          id: org.id,
          name: org.name,
          slug: org.slug,
          imageUrl: org.imageUrl,
          createdAt: org.createdAt,
          membersCount,
          walletBalance: summary?.walletBalance || 0,
          maxOverdraft: summary?.maxOverdraft || 10,
          gamesCount: summary?.gamesCount || 0
        }
      })
    )

    const response: OrganizationsListResponse = {
      organizations,
      totalCount,
      hasMore: offset + limit < totalCount
    }

    return NextResponse.json(response)
  } catch (error) {
    console.error("[API] Error fetching organizations:", error)

    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.PERMISSION_DENIED), code: ERROR_CODES.PERMISSION_DENIED },
        { status: 403 }
      )
    }

    await captureApiError(error, "/api/admin/organizations", "GET")
    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR), code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}
