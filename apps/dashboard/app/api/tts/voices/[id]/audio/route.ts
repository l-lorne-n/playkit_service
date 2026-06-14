import { type NextRequest, NextResponse } from "next/server"
import { SCOPES } from "@playkit/auth/scopes"
import { getTtsVoiceById, ttsVoiceLinkExists } from "@playkit/db"
import { captureApiError } from "@playkit/common/sentry"
import { requireTitleAccess, toAccessResponse } from "@/utils/access"
import { cleanString } from "../../_utils"

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params
    const titleId = cleanString(request.nextUrl.searchParams.get("titleId"))

    if (!titleId) {
      return NextResponse.json({ error: "titleId is required" }, { status: 400 })
    }

    const gate = await requireTitleAccess(titleId, SCOPES.GAME_READ)
    if (!gate.ok) return toAccessResponse(gate)

    const voice = await getTtsVoiceById(id, gate.title.owner_id)
    if (!voice?.preview_audio_hex) {
      return NextResponse.json({ error: "Audio not found" }, { status: 404 })
    }

    // Same visibility rule as the list: the voice belongs to this title or
    // is linked into it.
    const visible =
      voice.owner_title_id === titleId ||
      (await ttsVoiceLinkExists(titleId, gate.title.owner_id, voice.id))
    if (!visible) {
      return NextResponse.json({ error: "Audio not found" }, { status: 404 })
    }

    const audio = Buffer.from(voice.preview_audio_hex, "hex")
    if (audio.length === 0) {
      return NextResponse.json({ error: "Audio not found" }, { status: 404 })
    }

    return new NextResponse(new Uint8Array(audio), {
      headers: {
        "Content-Type":
          voice.preview_audio_format === "wav" ? "audio/wav" : "audio/mpeg",
        "Content-Length": String(audio.length),
        "Cache-Control": "private, max-age=3600",
      },
    })
  } catch (error) {
    console.error("[TTS_VOICES] audio fetch failed:", error)
    await captureApiError(error, "/api/tts/voices/[id]/audio", "GET")
    return NextResponse.json(
      { error: "Failed to fetch voice preview audio" },
      { status: 500 },
    )
  }
}
