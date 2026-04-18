// Developer onboarding — shared types (client + server safe).
//
// NOTE: Keep this file free of server-only imports so client components can
// import it for prop typing without triggering the server-only boundary.

export type ApplicationStatus = "none" | "pending" | "approved" | "rejected"

export type OnboardingStep = "welcome" | "application" | "pending" | "approved"

/** Structured developer application payload — mirrors the legacy survey fields. */
export type DeveloperApplicationInput = {
  occupation:
    | "student"
    | "indie_developer"
    | "developer"
    | "enterprise"
    | "planner"
  ai_purpose: "embed_ai" | "new_gameplay" | "other"
  engine_preference: "unity" | "javascript"
  experience_level: "experienced" | "no_experience"
  referral_source: "xiaohongshu" | "friend" | "class" | "other"
}

/** State persisted on Clerk `publicMetadata.developerApplication`. */
export type DeveloperApplicationRecord = {
  status: Exclude<ApplicationStatus, "none">
  submittedAt: string
  reviewedAt?: string
  reviewerUserId?: string
  rejectionReason?: string
  /** Copy of the submitted application payload, kept for admin review. */
  application: DeveloperApplicationInput
}

/** Props consumed by onboarding client components. */
export type OnboardingSnapshot = {
  status: ApplicationStatus
  submittedAt: string | null
  rejectionReason: string | null
  /** Rough SLA (hours) displayed in the pending card. */
  reviewEtaHours: number
}

export const DEVELOPER_APPLICATION_REVIEW_ETA_HOURS = 48
