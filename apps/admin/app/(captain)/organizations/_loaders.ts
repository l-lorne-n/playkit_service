import "server-only"
import { createClerkClient } from "@clerk/backend"
import { getOwnerSummariesBatch } from "@playkit/db"
import type { OrgListResult, OrgRow } from "./_types"

const clerk = () =>
  createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY! })

export async function listOrganizations(params: {
  page: number
  pageSize: number
  search: string
}): Promise<OrgListResult> {
  const cc = clerk()
  const offset = (Math.max(1, params.page) - 1) * params.pageSize

  const resp = await cc.organizations.getOrganizationList({
    query: params.search || undefined,
    limit: params.pageSize,
    offset,
  })

  const orgs = resp.data
  const total = resp.totalCount ?? orgs.length
  const orgIds = orgs.map((o) => o.id)
  const summaries = await getOwnerSummariesBatch(orgIds)

  const rows: OrgRow[] = await Promise.all(
    orgs.map(async (org) => {
      const summary = summaries.get(org.id)
      let membersCount = 0
      try {
        const memberships =
          await cc.organizations.getOrganizationMembershipList({
            organizationId: org.id,
            limit: 1,
          })
        membersCount = memberships.totalCount ?? 0
      } catch {
        // ignore
      }
      return {
        id: org.id,
        name: org.name,
        slug: org.slug ?? null,
        imageUrl: org.imageUrl ?? null,
        createdAt: org.createdAt,
        membersCount,
        walletBalance: summary?.walletBalance ?? 0,
        maxOverdraft: summary?.maxOverdraft ?? 0,
        gamesCount: summary?.gamesCount ?? 0,
      }
    }),
  )

  return { rows, total }
}
