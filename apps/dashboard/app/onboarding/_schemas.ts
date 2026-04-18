// Developer onboarding — Zod schemas shared by server actions & client forms.

import { z } from "zod"

export const OccupationEnum = z.enum([
  "student",
  "indie_developer",
  "developer",
  "enterprise",
  "planner",
])

export const AiPurposeEnum = z.enum(["embed_ai", "new_gameplay", "other"])

export const EngineEnum = z.enum(["unity", "javascript"])

export const ExperienceEnum = z.enum(["experienced", "no_experience"])

export const ReferralEnum = z.enum(["xiaohongshu", "friend", "class", "other"])

export const SubmitDeveloperApplicationSchema = z.object({
  occupation: OccupationEnum,
  ai_purpose: AiPurposeEnum,
  engine_preference: EngineEnum,
  experience_level: ExperienceEnum,
  referral_source: ReferralEnum,
})

export type SubmitDeveloperApplicationInput = z.infer<
  typeof SubmitDeveloperApplicationSchema
>
