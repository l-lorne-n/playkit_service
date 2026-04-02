import { type NextRequest, NextResponse } from "next/server"
import { updatePlatformModelTemplate, deletePlatformModelTemplate } from "@playkit/db"
import { requireRole } from "@playkit/auth/server"
import { ERROR_CODES } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

export async function PUT(request: NextRequest, { params }: { params: Promise<{ templateId: string }> }) {
  try {
    await requireRole(["maintainer", "administrator", "super_admin","creator"])

    const { templateId } = await params;
    const body = await request.json();
    const {
      modelName,
      correspondingModelName,
      provider,
      baseUrl,
      apiKey,
      keyType,
      keyReference,
      billingEnabled,
      billingMode,
      series,
      icon,
    } = body;


    // 1. Validate fields that are always required for an update.
    // Note: baseUrl can be empty for native providers (gateway, openai, google, etc.)
    if (
      !modelName ||
      !correspondingModelName ||
      !provider ||
      !series ||
      typeof billingEnabled !== "boolean" ||
      !billingMode ||
      !["token", "call", "hybrid"].includes(billingMode)
    ) {
      return NextResponse.json(
        {
          error: "Missing one or more required fields.",
          code: ERROR_CODES.MISSING_PARAMS,
        },
        { status: 400 },
      );
    }

    
    // 3. Build a data object with all required fields explicitly typed.
    console.log('[DEBUG API] body.modelDescription:', body.modelDescription, typeof body.modelDescription)
    const updateData = {
      modelName: body.modelName,
      correspondingModelName: body.correspondingModelName,
      provider: body.provider,
      baseUrl: body.baseUrl,
      apiKey: body.apiKey,
      keyType: body.keyType, // 添加keyType参数
      keyReference: body.keyReference,
      usdCostPerCall: body.usdCostPerCall,
      inputCostUsdPerMtok: body.inputCostUsdPerMtok,
      outputCostUsdPerMtok: body.outputCostUsdPerMtok,
      usageLimitUsd: body.usageLimitUsd,
      billingEnabled: body.billingEnabled,
      billingMode: body.billingMode,
      modelType: body.modelType,
      modelDescription: body.modelDescription,
      series: body.series,
      icon: body.icon,
      speed: body.speed,
      sizeValidationMode: body.sizeValidationMode,
      sizeValidationMaxWidth: body.sizeValidationMaxWidth,
      sizeValidationMaxHeight: body.sizeValidationMaxHeight,
      sizeValidationMultiplier: body.sizeValidationMultiplier,
      sizeValidationEnum: body.sizeValidationEnum,
      sizeAspectRatioMap: body.sizeAspectRatioMap,
      isRecommended: body.isRecommended,
      supportsImageInput: body.supportsImageInput,
      maxInputImages: body.maxInputImages,
      isMultimodalTextModel: body.isMultimodalTextModel,
      contextWindow: body.contextWindow,
      maxOutputTokens: body.maxOutputTokens,
      supportsReasoning: body.supportsReasoning,
      supportsToolCall: body.supportsToolCall,
      supportsStructuredOutput: body.supportsStructuredOutput,
    };
    
    // The database function should handle the placeholder logic.
    // We just pass the complete, validated data.
    const updatedTemplate = await updatePlatformModelTemplate(templateId, updateData);

    // --- [FIX END] ---

    return NextResponse.json(updatedTemplate);
  } catch (error) {
    console.error("[SERVER] Failed to update platform model template:", error);
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: "Administrator role required", code: ERROR_CODES.AUTH_UNAUTHORIZED },
        { status: 403 },
      );
    }
    await captureApiError(error, "/api/admin/platform-models/[templateId]", "PUT")
    return NextResponse.json({ error: "Internal server error", code: ERROR_CODES.INTERNAL_ERROR }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ templateId: string }> }) {
  try {
    await requireRole(["maintainer", "administrator", "super_admin","creator"])

    const { templateId } = await params

    await deletePlatformModelTemplate(templateId)

    return new NextResponse(null, { status: 204 })
  } catch (error) {
    console.error("[SERVER] Failed to delete platform model template:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: "Administrator role required", code: ERROR_CODES.AUTH_UNAUTHORIZED },
        { status: 403 },
      )
    }
    await captureApiError(error, "/api/admin/platform-models/[templateId]", "DELETE")
    return NextResponse.json({ error: "Internal server error", code: ERROR_CODES.INTERNAL_ERROR }, { status: 500 })
  }
}
