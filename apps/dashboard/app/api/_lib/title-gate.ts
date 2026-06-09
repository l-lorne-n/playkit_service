import { NextResponse } from "next/server"
import {
  getGameMembership,
  getGamesByTitle,
  getTitleById,
  type Title,
} from "@playkit/db"
import { hasScope, type Scope } from "@playkit/auth/scopes"
import { isPlatformAdmin } from "./game-gate"

function titleNotFoundResponse() {
  return NextResponse.json({ error: "Title not found" }, { status: 404 })
}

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
  const platformAdmin = isPlatformAdmin(args.userRole)
  const title = await getTitleById(args.titleId)

  if (!title) return { ok: false, response: titleNotFoundResponse() }
  if (!platformAdmin && title.owner_id !== args.ownerId) {
    return { ok: false, response: titleNotFoundResponse() }
  }

  if (platformAdmin) {
    return { ok: true, title, platformAdmin }
  }

  if (
    hasScope(
      { userId: args.userId, orgRole: args.orgRole, gameRole: null },
      args.scope,
    )
  ) {
    return { ok: true, title, platformAdmin }
  }

  const games = await getGamesByTitle(args.titleId)
  for (const game of games) {
    const gameRole = await getGameMembership(game.id, args.userId)
    if (
      hasScope(
        { userId: args.userId, orgRole: args.orgRole, gameRole },
        args.scope,
        { gameId: game.id },
      )
    ) {
      return { ok: true, title, platformAdmin }
    }
  }

  return { ok: false, response: titleNotFoundResponse() }
}
