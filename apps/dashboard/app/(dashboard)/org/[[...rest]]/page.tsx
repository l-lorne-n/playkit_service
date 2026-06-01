import type { Metadata } from "next"
import { requirePlatformRole } from "@playkit/auth/server"
import { clerkClient, currentUser } from "@clerk/nextjs/server"
import { getOwnerContext } from "@/utils/owner"
import { getGamesByOwner, getWallet } from "@playkit/db"
import { OrgPageClient } from "../_components/org-page-client"

export const metadata: Metadata = {
  title: "Organization · PlayKit",
}
export const dynamic = "force-dynamic"

export default async function OrgPage() {
  await requirePlatformRole([
    "developer",
    "maintainer",
    "administrator",
    "super_admin",
    "creator",
  ])

  const ctx = await getOwnerContext()
  const user = await currentUser()

  // Fetch games count and wallet balance in parallel
  const [games, wallet] = await Promise.all([
    getGamesByOwner(ctx.ownerId).catch(() => []),
    getWallet(ctx.ownerId).catch(() => null),
  ])

  if (ctx.isOrganization && ctx.orgId) {
    const client = await clerkClient()
    const [org, memberships] = await Promise.all([
      client.organizations.getOrganization({
        organizationId: ctx.orgId,
      }),
      client.organizations.getOrganizationMembershipList({
        organizationId: ctx.orgId,
        limit: 1,
      }).catch(() => ({ totalCount: 0 })),
    ])

    return (
      <OrgPageClient
        kind="organization"
        orgName={org.name}
        orgSlug={org.slug ?? null}
        orgImageUrl={org.imageUrl}
        orgCreatedAt={org.createdAt}
        memberCount={memberships.totalCount ?? 0}
        gamesCount={games.length}
        balanceUsd={wallet?.balance_usd ?? null}
      />
    )
  }

  // Personal workspace
  return (
    <OrgPageClient
      kind="personal"
      userName={user?.fullName ?? user?.username ?? "User"}
      userImageUrl={user?.imageUrl ?? null}
      userEmail={user?.primaryEmailAddress?.emailAddress ?? null}
      gamesCount={games.length}
      balanceUsd={wallet?.balance_usd ?? null}
    />
  )
}
