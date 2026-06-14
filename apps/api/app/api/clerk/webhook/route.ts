/**
 * Clerk Webhook — user + organization sync (migrated from the legacy apps/webhook
 * Hono service; Stripe already moved here).
 * POST /api/clerk/webhook
 *
 * Verifies the svix signature, then mirrors Clerk into our DB:
 *   - user.created/updated            → role sync + identity (email/name/phone) + dev account
 *   - organization.created/updated    → organizations upsert
 *   - organization.deleted            → organizations + members delete
 *   - organizationMembership.*         → organization_members upsert/remove (+ token revoke on leave)
 *   - sms.created                      → China SMS relay (kept on this endpoint)
 *
 * Deploy note: Clerk's signing secret is per-endpoint. CLERK_WEBHOOK_SECRET here
 * must be THIS endpoint's secret (api.playkit.ai/api/clerk/webhook), not the old
 * apps/webhook endpoint's.
 */
import { type NextRequest, NextResponse } from "next/server"
import { Webhook } from "svix"
import { createClerkClient } from "@clerk/backend"
import {
  syncUserRole,
  upsertUserIdentity,
  createDeveloperAccount,
  getDeveloperAccount,
  revokeTokensByCreator,
  revokeRefreshTokensByCreator,
  recordSystemEvent,
  upsertOrganization,
  deleteOrganization,
  upsertOrgMembership,
  removeOrgMembership,
} from "@playkit/db"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const clerkClient = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY })

const DEVELOPER_ROLES = ["developer", "maintainer", "administrator", "super_admin", "creator"]

interface ClerkEvent {
  type: string
  data: Record<string, any>
}

export async function POST(req: NextRequest) {
  const secret = process.env.CLERK_WEBHOOK_SECRET
  if (!secret) {
    await captureApiError(new Error("CLERK_WEBHOOK_SECRET not set"), "/api/clerk/webhook", "POST")
    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.WEBHOOK_PROCESSING_FAILED), code: ERROR_CODES.WEBHOOK_PROCESSING_FAILED },
      { status: 500 },
    )
  }

  let event: ClerkEvent
  try {
    const payload = await req.text()
    const headers = {
      "svix-id": req.headers.get("svix-id") ?? "",
      "svix-timestamp": req.headers.get("svix-timestamp") ?? "",
      "svix-signature": req.headers.get("svix-signature") ?? "",
    }
    event = new Webhook(secret).verify(payload, headers) as ClerkEvent
  } catch {
    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.WEBHOOK_INVALID_SIGNATURE), code: ERROR_CODES.WEBHOOK_INVALID_SIGNATURE },
      { status: 400 },
    )
  }

  console.log(`[CLERK-WEBHOOK] ${event.type}`)

  try {
    switch (event.type) {
      case "user.created":
      case "user.updated":
        await handleUser(event)
        break
      case "organization.created":
      case "organization.updated":
        await handleOrganizationUpsert(event)
        break
      case "organization.deleted":
        await deleteOrganization(String(event.data.id))
        break
      case "organizationMembership.created":
      case "organizationMembership.updated":
        await handleMembershipUpsert(event)
        break
      case "organizationMembership.deleted":
        await handleMembershipDeleted(event)
        break
      case "sms.created":
        return await handleSms(event)
      default:
        console.log(`[CLERK-WEBHOOK] unhandled: ${event.type}`)
    }
    return NextResponse.json({ success: true, eventType: event.type })
  } catch (error) {
    console.error(`[CLERK-WEBHOOK] error handling ${event.type}:`, error)
    await captureApiError(error, "/api/clerk/webhook", "POST", { eventType: event.type })
    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.WEBHOOK_PROCESSING_FAILED), code: ERROR_CODES.WEBHOOK_PROCESSING_FAILED },
      { status: 500 },
    )
  }
}

async function handleUser(event: ClerkEvent) {
  const d = event.data
  const userId = String(d.id)
  const role = d.public_metadata?.role || "player"
  const email = d.email_addresses?.[0]?.email_address ?? null
  const phone = d.phone_numbers?.[0]?.phone_number ?? null
  const name = `${d.first_name || ""} ${d.last_name || ""}`.trim() || email || null

  // Keep Clerk metadata consistent with the resolved role (port of legacy logic).
  const currentRole = d.public_metadata?.role || "player"
  if (currentRole !== role) {
    try {
      await clerkClient.users.updateUserMetadata(userId, {
        publicMetadata: { role: role === "player" ? undefined : role },
      })
    } catch (err) {
      console.error(`[CLERK-WEBHOOK] metadata update failed for ${userId}:`, err)
    }
  }

  await syncUserRole(userId, role)
  await upsertUserIdentity({ clerkUserId: userId, email, name, phone })

  if (DEVELOPER_ROLES.includes(role)) {
    const existing = await getDeveloperAccount(userId)
    if (!existing) await createDeveloperAccount(userId)
  }

  if (role !== "player") {
    await recordSystemEvent({
      eventType: event.type === "user.created" ? "user_signup_with_role" : "user_role_updated_via_clerk",
      subjectUserId: userId,
      targetType: "user",
      targetId: userId,
      details: { role, source: event.type === "user.created" ? "invitation" : "clerk_update" },
    })
  }
}

async function handleOrganizationUpsert(event: ClerkEvent) {
  const d = event.data
  await upsertOrganization({
    clerkOrgId: String(d.id),
    name: d.name ?? null,
    slug: d.slug ?? null,
    imageUrl: d.image_url ?? null,
    createdBy: d.created_by ?? null,
  })
}

async function handleMembershipUpsert(event: ClerkEvent) {
  const d = event.data
  const orgId = d.organization?.id
  const userId = d.public_user_data?.user_id
  if (!orgId || !userId) return
  await upsertOrgMembership({
    clerkOrgId: String(orgId),
    clerkUserId: String(userId),
    role: d.role ?? null,
  })
}

async function handleMembershipDeleted(event: ClerkEvent) {
  const d = event.data
  const orgId = d.organization?.id
  const userId = d.public_user_data?.user_id
  if (!orgId || !userId) return
  // Existing behavior: revoke the member's tokens for this org.
  await revokeTokensByCreator(String(orgId), String(userId))
  await revokeRefreshTokensByCreator(String(orgId), String(userId))
  await removeOrgMembership(String(orgId), String(userId))
}

// China SMS relay — Clerk delivers OTP SMS events here for +86 numbers.
async function handleSms(event: ClerkEvent): Promise<NextResponse> {
  const d = event.data
  const toPhone: string | undefined = d.to_phone_number
  const otp: string | undefined = d.data?.otp_code
  if (toPhone?.startsWith("+86") && otp) {
    const phone = toPhone.slice(3)
    const url = `https://push.spug.cc/send/BYEgRjnP3D8w5x7o?code=${otp}&targets=${phone}`
    const res = await fetch(url, { method: "GET", headers: { "User-Agent": "PlayKit-SMS-Service/1.0" } })
    if (!res.ok) {
      return NextResponse.json({ success: false, message: "SMS relay failed" }, { status: 500 })
    }
  }
  return NextResponse.json({ success: true })
}
