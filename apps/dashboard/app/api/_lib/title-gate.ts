import { NextResponse } from "next/server"
import { type Title } from "@playkit/db"
import { type Scope } from "@playkit/auth/scopes"
import { requireTitleAccess, toAccessResponse } from "@/utils/access"

/**
 * Thin wrapper over the central confirmer in `@/utils/access`.
 *
 * Delegates to {@link requireTitleAccess} so per-title gating runs through one
 * engine, while keeping the original `{ ok, title, platformAdmin } | { ok,
 * response }` shape so existing callers stay unchanged. `platformRoles: null`
 * keeps the platform-role floor the caller's responsibility (preserving the
 * original behaviour).
 *
 * New code should prefer calling {@link requireTitleAccess} directly.
 */

export type TitleGateOk = {
  ok: true
  title: Title
  platformAdmin: boolean
}

export type TitleGateFail = { ok: false; response: NextResponse }

export async function gateTitleAccess(args: {
  titleId: string
  userId: string
  userRole: string
  ownerId: string
  orgRole: string | null
  scope: Scope
}): Promise<TitleGateOk | TitleGateFail> {
  const result = await requireTitleAccess(args.titleId, args.scope, {
    platformRoles: null,
  })
  if (!result.ok) return { ok: false, response: toAccessResponse(result) }
  return { ok: true, title: result.title, platformAdmin: result.platformAdmin }
}
