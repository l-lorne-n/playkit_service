import "server-only"

import { currentUser } from "@clerk/nextjs/server"
import type {
  DeveloperApplicationRecord,
  OnboardingSnapshot,
} from "./_types"
import { DEVELOPER_APPLICATION_REVIEW_ETA_HOURS } from "./_types"

/**
 * Reads the current developer application state from Clerk `publicMetadata`.
 *
 * We intentionally read from `currentUser()` rather than `sessionClaims`
 * because the session JWT lags behind metadata writes — users who just
 * submitted would otherwise see a stale "no application" view.
 *
 * Server-only: never import this from a client component. Prop types travel
 * through `_types.ts` instead.
 */
export async function loadOnboardingSnapshot(): Promise<OnboardingSnapshot> {
  const user = await currentUser()
  const record =
    (user?.publicMetadata?.developerApplication as
      | DeveloperApplicationRecord
      | undefined) ?? null

  if (!record) {
    return {
      status: "none",
      submittedAt: null,
      rejectionReason: null,
      reviewEtaHours: DEVELOPER_APPLICATION_REVIEW_ETA_HOURS,
    }
  }

  return {
    status: record.status,
    submittedAt: record.submittedAt ?? null,
    rejectionReason: record.rejectionReason ?? null,
    reviewEtaHours: DEVELOPER_APPLICATION_REVIEW_ETA_HOURS,
  }
}
