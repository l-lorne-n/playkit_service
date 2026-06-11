import { type NextRequest, NextResponse } from "next/server"
import { SCOPES } from "@playkit/auth/scopes"
import {
  createLog,
  getTtsVoiceById,
  softDeleteTtsVoice,
  ttsVoiceNameExists,
  updateTtsVoice,
} from "@playkit/db"
import { captureApiError } from "@playkit/common/sentry"
import { requirePlatformRole } from "@/utils/roles"
import { getOwnerContext } from "@/utils/owner"
import { gateTitleAccess } from "../../../_lib/title-gate"
import {
  cleanString,
  parseDefaultSettings,
  serializeTtsVoice,
} from "../_utils"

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

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { userId, userRole } = await requirePlatformRole([...DASHBOARD_ROLES])
    const { ownerId, orgRole } = await getOwnerContext()
    const { id } = await params
    const current = await getTtsVoiceById(id)

    if (!current) {
      return NextResponse.json({ error: "Voice not found" }, { status: 404 })
    }

    const gate = await gateTitleAccess({
      titleId: current.owner_title_id,
      userId,
      userRole,
      ownerId,
      orgRole,
      scope: SCOPES.GAME_EDIT,
    })
    if (!gate.ok) return gate.response

    const body = (await request.json()) as Record<string, unknown>
    const nextName = cleanString(body.name, 120)
    const description =
      body.description === null ? null : cleanString(body.description, 1000)
    const defaultSettings = parseDefaultSettings(body.default_settings)

    if (nextName) {
      const duplicate = await ttsVoiceNameExists(
        current.owner_title_id,
        gate.title.owner_id,
        nextName,
        current.id,
      )
      if (duplicate) {
        return NextResponse.json(
          { error: "A custom voice with this name already exists" },
          { status: 409 },
        )
      }
    }

    const updated = await updateTtsVoice(current.id, gate.title.owner_id, {
      name: nextName ?? undefined,
      description:
        body.description === undefined ? undefined : description,
      defaultSettings:
        body.default_settings === undefined ? undefined : defaultSettings,
    })

    if (!updated) {
      return NextResponse.json({ error: "Voice not found" }, { status: 404 })
    }

    await createLog({
      userId,
      action: "tts_voice_update",
      details: {
        title_id: current.owner_title_id,
        owner_id: gate.title.owner_id,
        voice_id: current.voice_id,
        tts_voice_id: current.id,
      },
    }).catch(() => {})

    return NextResponse.json({ voice: serializeTtsVoice(updated) })
  } catch (error) {
    const authError = authErrorResponse(error)
    if (authError) return authError
    console.error("[TTS_VOICES] update failed:", error)
    await captureApiError(error, "/api/tts/voices/[id]", "PATCH")
    return NextResponse.json(
      { error: "Failed to update custom voice" },
      { status: 500 },
    )
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { userId, userRole } = await requirePlatformRole([...DASHBOARD_ROLES])
    const { ownerId, orgRole } = await getOwnerContext()
    const { id } = await params
    const current = await getTtsVoiceById(id)

    if (!current) {
      return NextResponse.json({ error: "Voice not found" }, { status: 404 })
    }

    const gate = await gateTitleAccess({
      titleId: current.owner_title_id,
      userId,
      userRole,
      ownerId,
      orgRole,
      scope: SCOPES.GAME_EDIT,
    })
    if (!gate.ok) return gate.response

    const deleted = await softDeleteTtsVoice(current.id, gate.title.owner_id)
    if (!deleted) {
      return NextResponse.json({ error: "Voice not found" }, { status: 404 })
    }

    await createLog({
      userId,
      action: "tts_voice_delete",
      details: {
        title_id: current.owner_title_id,
        owner_id: gate.title.owner_id,
        voice_id: current.voice_id,
        tts_voice_id: current.id,
      },
    }).catch(() => {})

    return NextResponse.json({ success: true })
  } catch (error) {
    const authError = authErrorResponse(error)
    if (authError) return authError
    console.error("[TTS_VOICES] delete failed:", error)
    await captureApiError(error, "/api/tts/voices/[id]", "DELETE")
    return NextResponse.json(
      { error: "Failed to delete custom voice" },
      { status: 500 },
    )
  }
}
