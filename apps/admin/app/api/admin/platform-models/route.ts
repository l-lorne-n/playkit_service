import { type NextRequest, NextResponse } from "next/server"
import { getPlatformModelTemplates, createPlatformModelTemplate, getRecommendedTemplates } from "@playkit/db"
import { requireRole } from "@playkit/auth/server"
import { ERROR_CODES } from "@playkit/common/errors"

export async function GET(request: NextRequest) {
  try {
    // AI市场对所有开发者开放浏览
    await requireRole(["developer", "maintainer", "administrator", "super_admin","creator"])

    const { searchParams } = new URL(request.url)
    const recommended = searchParams.get("recommended")
    const modelType = searchParams.get("type") as 'text' | 'image' | 'transcription' | null

    // 如果请求推荐模型（带badge的模板，仅用于UI展示）
    if (recommended === "true") {
      const templates = await getRecommendedTemplates(modelType || undefined)
      return NextResponse.json(templates)
    }

    // 否则返回所有模型
    const templates = await getPlatformModelTemplates()
    return NextResponse.json(templates)
  } catch (error) {
    console.error("[SERVER] Failed to fetch platform model templates:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: "Administrator role required", code: ERROR_CODES.AUTH_UNAUTHORIZED },
        { status: 403 },
      )
    }
    return NextResponse.json({ error: "Internal server error", code: ERROR_CODES.INTERNAL_ERROR }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    await requireRole(["maintainer", "administrator", "super_admin","creator"])

    const {
      modelName,
      correspondingModelName,
      provider,
      baseUrl,
      apiKey,
      keyType,
      keyReference,
      usdCostPerCall,
      inputCostUsdPerMtok,
      outputCostUsdPerMtok,
      billingEnabled,
      billingMode,
      modelType,
      modelDescription,
      series,
      icon,
      speed,
      sizeValidationMode,
      sizeValidationMaxWidth,
      sizeValidationMaxHeight,
      sizeValidationMultiplier,
      sizeValidationEnum,
      sizeAspectRatioMap,
      isRecommended,
      groupId,  // 关联到 model_provider_group
      weight,   // provider 权重 (0-100)
      supportsImageInput, // 是否支持图像输入 (img2img)
      maxInputImages,     // 最大输入图像数量
      isMultimodalTextModel, // 是否为多模态文本模型（使用 text API 但输出图像）
      // Model spec fields (from models.dev)
      contextWindow,
      maxOutputTokens,
      supportsReasoning,
      supportsToolCall,
      supportsStructuredOutput,
    } = await request.json()

    // Validate required fields (baseUrl is optional for native providers)
    if (
      !modelName ||
      !correspondingModelName ||
      !provider ||
      typeof billingEnabled !== "boolean" ||
      !billingMode ||
      !["token", "call", "hybrid"].includes(billingMode) ||
      !series
    ) {
      return NextResponse.json(
        {
          error: "All required fields must be provided with valid values",
          code: ERROR_CODES.MISSING_PARAMS,
        },
        { status: 400 },
      )
    }

    // Validate key configuration (either apiKey or keyReference must be provided)
    if (keyType === "reference") {
      if (!keyReference) {
        return NextResponse.json(
          {
            error: "Key reference is required when using key vault",
            code: ERROR_CODES.MISSING_PARAMS,
          },
          { status: 400 },
        )
      }
    } else {
      if (!apiKey) {
        return NextResponse.json(
          {
            error: "API key is required when using direct key configuration",
            code: ERROR_CODES.MISSING_PARAMS,
          },
          { status: 400 },
        )
      }
    }

    // Validate cost fields if provided
    if (inputCostUsdPerMtok !== undefined && (typeof inputCostUsdPerMtok !== "number" || inputCostUsdPerMtok < 0)) {
      return NextResponse.json(
        {
          error: "Input cost per million tokens must be a non-negative number",
          code: ERROR_CODES.MISSING_PARAMS,
        },
        { status: 400 },
      )
    }

    if (outputCostUsdPerMtok !== undefined && (typeof outputCostUsdPerMtok !== "number" || outputCostUsdPerMtok < 0)) {
      return NextResponse.json(
        {
          error: "Output cost per million tokens must be a non-negative number",
          code: ERROR_CODES.MISSING_PARAMS,
        },
        { status: 400 },
      )
    }

    // Validate usdCostPerCall field
    if (usdCostPerCall !== undefined && (typeof usdCostPerCall !== "number" || usdCostPerCall < 0)) {
      return NextResponse.json(
        {
          error: "USD cost per call must be a non-negative number",
          code: ERROR_CODES.MISSING_PARAMS,
        },
        { status: 400 },
      )
    }

    // Create the platform model template
    const template = await createPlatformModelTemplate({
      modelName,
      correspondingModelName,
      provider,
      baseUrl,
      apiKey: keyType === "direct" ? apiKey : undefined,
      keyReference: keyType === "reference" ? keyReference : undefined,
      usdCostPerCall: usdCostPerCall || 0.01,
      inputCostUsdPerMtok: inputCostUsdPerMtok || 0.002,
      outputCostUsdPerMtok: outputCostUsdPerMtok || 0.01,
      billingEnabled: billingEnabled !== undefined ? billingEnabled : true,
      billingMode,
      modelType,
      modelDescription,
      series,
      icon,
      speed,
      sizeValidationMode,
      sizeValidationMaxWidth,
      sizeValidationMaxHeight,
      sizeValidationMultiplier,
      sizeValidationEnum,
      sizeAspectRatioMap,
      isRecommended,
      groupId,
      weight: weight ?? 100,
      supportsImageInput,
      maxInputImages,
      isMultimodalTextModel,
      contextWindow,
      maxOutputTokens,
      supportsReasoning,
      supportsToolCall,
      supportsStructuredOutput,
    })

    return NextResponse.json(template, { status: 201 })
  } catch (error) {
    console.error("[SERVER] Failed to create platform model template:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: "Administrator role required", code: ERROR_CODES.AUTH_UNAUTHORIZED },
        { status: 403 },
      )
    }
    return NextResponse.json({ error: "Internal server error", code: ERROR_CODES.INTERNAL_ERROR }, { status: 500 })
  }
}
