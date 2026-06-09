import { type NextRequest, NextResponse } from "next/server"
import { SCOPES } from "@playkit/auth/scopes"
import {
  createLog,
  createTtsVoiceLink,
  getTtsVoiceByVoiceId,
  ttsVoiceLinkExists,
} from "@playkit/db"
import { captureApiError } from "@playkit/common/sentry"
import { requirePlatformRole } from "@/utils/roles"
import { getOwnerContext } from "@/utils/owner"
import { gateTitleAccess } from "../../../_lib/title-gate"
import { cleanString, serializeTtsVoice } from "../_utils"

const DASHBOARD_ROLES = [
  "developer",
  "maintainer",
  "administrator",
  "super_admin",
  "creator",
] as const

function authErrorResponse(error: unknown): NextResponse | null {
  if (!(error instanceof Error)) return null
  if (error.message === "Unauthorized") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  if (error.message === "Insufficient permissions") {
    return NextResponse.json({ error: "Insufficient permissions" }, { status: 403 })
  }
  return null
}

export async function POST(request: NextRequest) {
  try {
    const { userId, userRole } = await requirePlatformRole([...DASHBOARD_ROLES])
    const { ownerId, orgRole } = await getOwnerContext()
    const body = (await request.json()) as Record<string, unknown>

    const titleId = cleanString(body.titleId)
    const voiceId = cleanString(body.voice_id, 160)

    if (!titleId || !voiceId) {
      return NextResponse.json(
        { error: "titleId and voice_id are required" },
        { status: 400 },
      )
    }

    const gate = await gateTitleAccess({
      titleId,
      userId,
      userRole,
      ownerId,
      orgRole,
      scope: SCOPES.GAME_EDIT,
    })
    if (!gate.ok) return gate.response

    const voice = await getTtsVoiceByVoiceId(voiceId, gate.title.owner_id)
    if (!voice) {
      return NextResponse.json(
        { error: "Voice not found in the current workspace" },
        { status: 404 },
      )
    }

    if (voice.owner_title_id === titleId) {
      return NextResponse.json(
        { error: "This voice already belongs to the current Title" },
        { status: 409 },
      )
    }

    const exists = await ttsVoiceLinkExists(titleId, gate.title.owner_id, voice.id)
    if (exists) {
      return NextResponse.json(
        { error: "This voice has already been added to the current Title" },
        { status: 409 },
      )
    }

    const link = await createTtsVoiceLink({
      ttsVoiceId: voice.id,
      ownerTitleId: titleId,
      ownerId: gate.title.owner_id,
      createdBy: userId,
    })

    await createLog({
      userId,
      action: "tts_voice_link_add",
      details: {
        title_id: titleId,
        source_title_id: voice.owner_title_id,
        owner_id: gate.title.owner_id,
        voice_id: voice.voice_id,
        tts_voice_id: voice.id,
        tts_voice_link_id: link.id,
      },
    }).catch(() => {})

    return NextResponse.json({
      voice: serializeTtsVoice({
        ...voice,
        link_id: link.id,
        is_linked: true,
        linked_at: link.created_at,
      }),
    })
  } catch (error) {
    const authError = authErrorResponse(error)
    if (authError) return authError
    console.error("[TTS_VOICE_LINKS] add failed:", error)
    await captureApiError(error, "/api/tts/voices/links", "POST")
    return NextResponse.json(
      { error: "Failed to add existing custom voice" },
      { status: 500 },
    )
  }
}
