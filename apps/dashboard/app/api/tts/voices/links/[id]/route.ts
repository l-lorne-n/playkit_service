import { NextResponse } from "next/server"
import { SCOPES } from "@playkit/auth/scopes"
import {
  createLog,
  getTtsVoiceLinkById,
  softDeleteTtsVoiceLink,
} from "@playkit/db"
import { captureApiError } from "@playkit/common/sentry"
import { requirePlatformRole } from "@/utils/roles"
import { getOwnerContext } from "@/utils/owner"
import { gateTitleAccess } from "../../../../_lib/title-gate"
import { authErrorResponse } from "@/utils/access"

const DASHBOARD_ROLES = [
  "developer",
  "maintainer",
  "administrator",
  "super_admin",
  "creator",
] as const

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { userId, userRole } = await requirePlatformRole([...DASHBOARD_ROLES])
    const { ownerId, orgRole } = await getOwnerContext()
    const { id } = await params
    const link = await getTtsVoiceLinkById(id, ownerId)

    if (!link) {
      return NextResponse.json({ error: "Voice link not found" }, { status: 404 })
    }

    const gate = await gateTitleAccess({
      titleId: link.owner_title_id,
      userId,
      userRole,
      ownerId,
      orgRole,
      scope: SCOPES.GAME_EDIT,
    })
    if (!gate.ok) return gate.response

    const deleted = await softDeleteTtsVoiceLink(link.id, gate.title.owner_id)
    if (!deleted) {
      return NextResponse.json({ error: "Voice link not found" }, { status: 404 })
    }

    await createLog({
      userId,
      action: "tts_voice_link_delete",
      details: {
        title_id: link.owner_title_id,
        owner_id: gate.title.owner_id,
        tts_voice_id: link.tts_voice_id,
        tts_voice_link_id: link.id,
      },
    }).catch(() => {})

    return NextResponse.json({ success: true })
  } catch (error) {
    const authError = authErrorResponse(error)
    if (authError) return authError
    console.error("[TTS_VOICE_LINKS] delete failed:", error)
    await captureApiError(error, "/api/tts/voices/links/[id]", "DELETE")
    return NextResponse.json(
      { error: "Failed to remove custom voice link" },
      { status: 500 },
    )
  }
}
