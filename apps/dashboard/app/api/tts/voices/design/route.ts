import { type NextRequest, NextResponse } from "next/server"
import { SCOPES } from "@playkit/auth/scopes"
import { createLog, getActiveTemplateByModel } from "@playkit/db"
import { captureApiError } from "@playkit/common/sentry"
import { requirePlatformRole } from "@/utils/roles"
import { getOwnerContext } from "@/utils/owner"
import { gateTitleAccess } from "../../../_lib/title-gate"
import {
  designMiniMaxVoice,
  minimaxVoiceErrorMessage,
  VOICE_DESIGN_PREVIEW_LIMIT,
} from "@/lib/tts/minimax-voice-design"
import {
  estimateVoiceDesignCostUsd,
  recordVoiceDesignCharge,
} from "@/lib/tts/billing"
import { cleanString, hexToBase64 } from "../_utils"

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
    const prompt = cleanString(body.prompt)
    const previewText = cleanString(body.preview_text)
    const aigcWatermark =
      typeof body.aigc_watermark === "boolean" ? body.aigc_watermark : false

    if (!titleId || !prompt || !previewText) {
      return NextResponse.json(
        { error: "titleId, prompt and preview_text are required" },
        { status: 400 },
      )
    }

    if (previewText.length > VOICE_DESIGN_PREVIEW_LIMIT) {
      return NextResponse.json(
        {
          error: `preview_text must be <= ${VOICE_DESIGN_PREVIEW_LIMIT} characters`,
        },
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

    const template = await getActiveTemplateByModel("minimax-speech-2.8-turbo")
    if (!template?.api_key) {
      return NextResponse.json(
        { error: "MiniMax TTS provider key is not configured" },
        { status: 503 },
      )
    }

    const requestId = crypto.randomUUID()
    const designed = await designMiniMaxVoice({
      template,
      apiKey: template.api_key,
      prompt,
      previewText,
      aigcWatermark,
    })

    const billing = await recordVoiceDesignCharge({
      ownerId: gate.title.owner_id,
      userId,
      provider: template.provider,
      characterCount: previewText.length,
      requestId,
    })

    await createLog({
      userId,
      action: "tts_voice_design",
      details: {
        title_id: titleId,
        owner_id: gate.title.owner_id,
        voice_id: designed.voiceId,
        preview_characters: previewText.length,
        billed_usd: billing.totalCostUsd,
        charged: billing.charged,
      },
    }).catch(() => {})

    return NextResponse.json({
      voice_id: designed.voiceId,
      trial_audio_hex: designed.trialAudioHex,
      trial_audio_base64: hexToBase64(designed.trialAudioHex),
      trial_audio_format: "mp3",
      preview_text: previewText,
      estimated_cost_usd: estimateVoiceDesignCostUsd(previewText.length),
      billing,
      base_resp: designed.baseResp,
    })
  } catch (error) {
    const authError = authErrorResponse(error)
    if (authError) return authError
    console.error("[TTS_VOICES] voice design failed:", error)
    await captureApiError(error, "/api/tts/voices/design", "POST")
    return NextResponse.json(
      { error: minimaxVoiceErrorMessage(error) },
      { status: 502 },
    )
  }
}
