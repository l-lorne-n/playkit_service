import { auth } from "@clerk/nextjs/server"
import type { Roles } from "@playkit/auth"
import { platformRoleAllowed, platformRoleAtLeast } from "@playkit/auth"
import { fail, type ActionFail } from "./action-result"

export type Actor = { userId: string; role: Roles }

export async function getActor(): Promise<Actor | ActionFail> {
  const { userId, sessionClaims } = await auth()
  if (!userId) return fail("UNAUTHORIZED", "未登录")
  const role = (sessionClaims?.metadata?.role ?? "player") as Roles
  return { userId, role }
}

/**
 * Gate a server action on the caller's PlayKit platform role
 * (player and developer share the baseline authorization level; higher
 * platform roles remain distinct).
 * Returns the resolved Actor or an ActionFail to surface directly.
 *
 * Per-tenant authz (can THIS user edit THIS specific game) lives in
 * `@playkit/auth/scopes` via requireScopeAction — these two helpers stack:
 * platform role at the door, scope at the action.
 */
export async function requireActorPlatformRole(
  allowed: Roles[],
): Promise<Actor | ActionFail> {
  const actor = await getActor()
  if ("ok" in actor) return actor
  if (!platformRoleAllowed(actor.role, allowed)) {
    return fail("FORBIDDEN", "权限不足")
  }
  return actor
}

export async function requireActorMinPlatformRole(
  min: Roles,
): Promise<Actor | ActionFail> {
  const actor = await getActor()
  if ("ok" in actor) return actor
  if (!platformRoleAtLeast(actor.role, min)) {
    return fail("FORBIDDEN", "权限不足")
  }
  return actor
}

export const isActor = (a: Actor | ActionFail): a is Actor => !("ok" in a)
