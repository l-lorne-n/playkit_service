"use server"

import { revalidatePath } from "next/cache"
import { currentUser, clerkClient } from "@clerk/nextjs/server"
import { completeSurvey } from "@playkit/db"
import {
  fail,
  getActor,
  isActor,
  ok,
  validate,
  writeAudit,
  type ActionResult,
} from "@playkit/console/server"
import {
  SubmitDeveloperApplicationSchema,
  type SubmitDeveloperApplicationInput,
} from "./_schemas"
import type { DeveloperApplicationRecord } from "./_types"

/**
 * Submit (or re-submit) a developer application.
 *
 * - Persists the survey responses in `user_survey_responses` so the existing
 *   analytics stack keeps working.
 * - Writes `publicMetadata.developerApplication = { status: "pending", ... }`
 *   via Clerk so the onboarding UI can reflect status immediately.
 * - Records an audit entry via `writeAudit` so admin tooling sees the event.
 * - Does NOT auto-upgrade the user's role — that happens when an admin
 *   approves the application.
 */
export async function submitDeveloperApplication(
  input: SubmitDeveloperApplicationInput,
): Promise<ActionResult<{ status: "pending"; submittedAt: string }>> {
  const actor = await getActor()
  if (!isActor(actor)) return actor

  // Only non-developers need to apply. Everyone else is either already a
  // developer or staff and should not be hitting this path.
  if (actor.role !== "player") {
    return fail("CONFLICT", "You already have dashboard access.")
  }

  const parsed = validate(SubmitDeveloperApplicationSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  const submittedAt = new Date().toISOString()

  // Map the form's compact `ai_purpose` value to the richer survey enum.
  const aiPurposeSurveyValue: "embed_npc" | "new_gameplay" | "other" =
    data.ai_purpose === "embed_ai"
      ? "embed_npc"
      : data.ai_purpose === "new_gameplay"
        ? "new_gameplay"
        : "other"

  try {
    // 1. Persist the survey (existing analytics table).
    await completeSurvey(actor.userId, {
      occupation: data.occupation,
      engine_preference: data.engine_preference,
      ai_purpose: [aiPurposeSurveyValue],
      referral_source: data.referral_source,
      experience_years: data.experience_level === "experienced" ? 5 : 0,
    })

    // 2. Record the application on Clerk publicMetadata so the UI has a
    //    single source of truth for status transitions.
    const user = await currentUser()
    if (!user) return fail("UNAUTHORIZED", "User not found.")

    const record: DeveloperApplicationRecord = {
      status: "pending",
      submittedAt,
      application: data,
    }

    const client = await clerkClient()
    await client.users.updateUserMetadata(actor.userId, {
      publicMetadata: {
        ...user.publicMetadata,
        developerApplication: record,
      },
    })

    // 3. Audit so the admin console shows the event.
    await writeAudit(actor, {
      action: "developer_application_submit",
      targetType: "user",
      targetId: actor.userId,
      details: {
        email: user.emailAddresses[0]?.emailAddress,
        name: user.fullName || user.firstName || null,
        application: data,
      },
    })

    // 4. TODO: send admin notification email when a shared email utility is
    //    available (resend is installed but no lib/email/* exists yet).

    revalidatePath("/onboarding")
    revalidatePath("/welcome")

    return ok({ status: "pending", submittedAt })
  } catch (err) {
    console.error("[ONBOARDING] submitDeveloperApplication failed", err)
    return fail("INTERNAL", "Failed to submit application.")
  }
}
