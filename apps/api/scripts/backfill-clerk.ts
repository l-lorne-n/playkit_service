/**
 * One-time backfill: pull all existing Clerk users + organizations (+ memberships)
 * and upsert them into the local mirror tables (users / organizations /
 * organization_members) via the SAME @playkit/db helpers the webhook uses.
 *
 * Idempotent + re-runnable: every write is an upsert. Safe to run multiple times.
 *
 * Run:
 *   cd apps/api
 *   CLERK_SECRET_KEY=sk_... DATABASE_URL=... npx tsx scripts/backfill-clerk.ts
 *
 * Run this ONCE after migrations 0026/0027 are applied and the new
 * /api/clerk/webhook endpoint is live, to seed history that predates the webhook.
 */
import { createClerkClient } from "@clerk/backend"
import {
  syncUserRole,
  upsertUserIdentity,
  upsertOrganization,
  upsertOrgMembership,
} from "@playkit/db"

const PAGE = 100

const clerk = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY })

async function backfillUsers() {
  let offset = 0
  let total = 0
  for (;;) {
    const res = await clerk.users.getUserList({ limit: PAGE, offset })
    const batch = res.data
    if (batch.length === 0) break
    for (const u of batch) {
      const role = (u.publicMetadata?.role as string) || "player"
      const email = u.emailAddresses?.[0]?.emailAddress ?? null
      const phone = u.phoneNumbers?.[0]?.phoneNumber ?? null
      const name = `${u.firstName || ""} ${u.lastName || ""}`.trim() || email || null
      await syncUserRole(u.id, role)
      await upsertUserIdentity({ clerkUserId: u.id, email, name, phone, source: "backfill" })
      total++
    }
    console.log(`[BACKFILL] users: ${total} synced...`)
    if (batch.length < PAGE) break
    offset += PAGE
  }
  console.log(`[BACKFILL] users done: ${total}`)
}

async function backfillOrgs() {
  let offset = 0
  let orgCount = 0
  let memberCount = 0
  for (;;) {
    const res = await clerk.organizations.getOrganizationList({ limit: PAGE, offset })
    const batch = res.data
    if (batch.length === 0) break
    for (const org of batch) {
      await upsertOrganization({
        clerkOrgId: org.id,
        name: org.name ?? null,
        slug: org.slug ?? null,
        imageUrl: org.imageUrl ?? null,
        createdBy: org.createdBy ?? null,
      })
      orgCount++

      // memberships for this org
      let mOffset = 0
      for (;;) {
        const mres = await clerk.organizations.getOrganizationMembershipList({
          organizationId: org.id,
          limit: PAGE,
          offset: mOffset,
        })
        const members = mres.data
        if (members.length === 0) break
        for (const m of members) {
          const userId = m.publicUserData?.userId
          if (!userId) continue
          await upsertOrgMembership({ clerkOrgId: org.id, clerkUserId: userId, role: m.role ?? null })
          memberCount++
        }
        if (members.length < PAGE) break
        mOffset += PAGE
      }
    }
    console.log(`[BACKFILL] orgs: ${orgCount}, members: ${memberCount}...`)
    if (batch.length < PAGE) break
    offset += PAGE
  }
  console.log(`[BACKFILL] orgs done: ${orgCount} orgs, ${memberCount} memberships`)
}

async function main() {
  if (!process.env.CLERK_SECRET_KEY) throw new Error("CLERK_SECRET_KEY required")
  console.log("[BACKFILL] starting Clerk → DB backfill")
  await backfillUsers()
  await backfillOrgs()
  console.log("[BACKFILL] complete")
}

void main().then(
  () => process.exit(0),
  (err) => {
    console.error("[BACKFILL] failed:", err)
    process.exit(1)
  },
)
