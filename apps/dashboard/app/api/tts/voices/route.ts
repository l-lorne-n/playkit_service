import { type NextRequest, NextResponse } from "next/server"
import { SCOPES } from "@playkit/auth/scopes"
import {
  createLog,
  createTtsVoice,
  DEFAULT_TTS_VOICE_BASE_MODEL,
  getActiveTemplateByModel,
  getTtsVoiceByVoiceId,
  listTtsVoicesByTitle,
  ttsVoiceNameExists,
} from "@playkit/db"
import { captureApiError } from "@playkit/common/sentry"
import { requirePlatformRole } from "@/utils/roles"
import { getOwnerContext } from "@/utils/owner"
import { gateTitleAccess } from "../../_lib/title-gate"
import {
  activateMiniMaxVoice,
  minimaxVoiceErrorMessage,
} from "@/lib/tts/minimax-voice-design"
import { recordVoiceActivationCharge } from "@/lib/tts/billing"
import {
  cleanString,
  parseDefaultSettings,
  serializeTtsVoice,
} from "./_utils"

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

export async function GET(request: NextRequest) {
  try {
    const { userId, userRole } = await requirePlatformRole([...DASHBOARD_ROLES])
    const { ownerId, orgRole } = await getOwnerContext()
    const titleId = cleanString(request.nextUrl.searchParams.get("titleId"))

    if (!titleId) {
      return NextResponse.json({ error: "titleId is required" }, { status: 400 })
    }

    const gate = await gateTitleAccess({
      titleId,
      userId,
      userRole,
      ownerId,
      orgRole,
      scope: SCOPES.GAME_READ,
    })
    if (!gate.ok) return gate.response

    const voices = await listTtsVoicesByTitle(titleId, gate.title.owner_id)
    return NextResponse.json({ voices: voices.map(serializeTtsVoice) })
  } catch (error) {
    const authError = authErrorResponse(error)
    if (authError) return authError
    console.error("[TTS_VOICES] list failed:", error)
    await captureApiError(error, "/api/tts/voices", "GET")
    return NextResponse.json(
      { error: "Failed to fetch custom voices" },
      { status: 500 },
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const { userId, userRole } = await requirePlatformRole([...DASHBOARD_ROLES])
    const { ownerId, orgRole } = await getOwnerContext()
    const body = (await request.json()) as Record<string, unknown>

    const titleId = cleanString(body.titleId)
    const voiceId = cleanString(body.voice_id, 160)
    const name = cleanString(body.name, 120)
    const description = cleanString(body.description, 1000)
    const designPrompt = cleanString(body.design_prompt, 4000)
    const previewText = cleanString(body.preview_text, 500)
    const previewAudioHex = cleanString(body.preview_audio_hex)
    const previewAudioFormat = cleanString(body.preview_audio_format, 20) ?? "mp3"
    const baseModel =
      cleanString(body.base_model, 120) ?? DEFAULT_TTS_VOICE_BASE_MODEL
    const defaultSettings = parseDefaultSettings(body.default_settings)

    if (!titleId || !voiceId || !name) {
      return NextResponse.json(
        { error: "titleId, voice_id and name are required" },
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

    const [duplicateName, duplicateVoice] = await Promise.all([
      ttsVoiceNameExists(titleId, gate.title.owner_id, name),
      getTtsVoiceByVoiceId(voiceId),
    ])
    if (duplicateName) {
      return NextResponse.json(
        { error: "A custom voice with this name already exists" },
        { status: 409 },
      )
    }
    if (duplicateVoice) {
      return NextResponse.json(
        { error: "This MiniMax voice_id has already been saved" },
        { status: 409 },
      )
    }

    const template = await getActiveTemplateByModel(baseModel)
    if (!template?.api_key) {
      return NextResponse.json(
        { error: "TTS provider key is not configured for this base_model" },
        { status: 503 },
      )
    }

    const requestId = crypto.randomUUID()
    const activation = await activateMiniMaxVoice({
      template,
      apiKey: template.api_key,
      voiceId,
    })

    const billing = await recordVoiceActivationCharge({
      ownerId: gate.title.owner_id,
      userId,
      template,
      characterCount: activation.usageCharacters,
      requestId,
    })

    const voice = await createTtsVoice({
      voiceId,
      name,
      description,
      designPrompt,
      baseModel,
      defaultSettings,
      previewText,
      previewAudioHex,
      previewAudioFormat,
      ownerTitleId: titleId,
      ownerId: gate.title.owner_id,
      createdBy: userId,
      activatedAt: new Date().toISOString(),
    })

    await createLog({
      userId,
      action: "tts_voice_save",
      details: {
        title_id: titleId,
        owner_id: gate.title.owner_id,
        voice_id: voice.voice_id,
        tts_voice_id: voice.id,
        activation_characters: activation.usageCharacters,
        billed_usd: billing.totalCostUsd,
        charged: billing.charged,
      },
    }).catch(() => {})

    return NextResponse.json({
      voice: serializeTtsVoice(voice),
      activation,
      billing,
    })
  } catch (error) {
    const authError = authErrorResponse(error)
    if (authError) return authError
    console.error("[TTS_VOICES] save failed:", error)
    await captureApiError(error, "/api/tts/voices", "POST")
    return NextResponse.json(
      { error: minimaxVoiceErrorMessage(error) },
      { status: 502 },
    )
  }
}
