import { z } from "zod"

export const GameRoleSchema = z.enum(["owner", "editor", "viewer"])

export const InviteMemberSchema = z.object({
  gameId: z.string().uuid(),
  userId: z.string().min(1),                // Clerk user_xxx
  gameRole: GameRoleSchema,
})
export type InviteMemberInput = z.infer<typeof InviteMemberSchema>

export const UpdateRoleSchema = z.object({
  gameId: z.string().uuid(),
  userId: z.string().min(1),
  gameRole: GameRoleSchema,
})
export type UpdateRoleInput = z.infer<typeof UpdateRoleSchema>

export const RemoveMemberSchema = z.object({
  gameId: z.string().uuid(),
  userId: z.string().min(1),
})
export type RemoveMemberInput = z.infer<typeof RemoveMemberSchema>
