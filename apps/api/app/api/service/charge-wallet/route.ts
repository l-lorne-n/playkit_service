import { type NextRequest } from "next/server"
import { createCorsResponse, handleCorsOptions } from "@/lib/cors"
import { captureApiError } from "@playkit/common/sentry"
import { chargeWallet, type ChargeOptions } from "@playkit/db"
import { calculateBillingUsd } from "@/lib/billing-utils"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { getGame } from "@playkit/db"

// ============================================
// 类型定义
// ============================================

interface ChargeWalletRequest {
  // 必需字段
  userId: string              // 用户ID (user_xxx)
  gameId: string              // 游戏ID (UUID)
  billingMode: "token" | "call"

  // Token 模式必需字段 (billingMode="token")
  promptTokens?: number       // 输入 token 数
  completionTokens?: number   // 输出 token 数
  modelName?: string          // 模型名称
  provider?: string           // 提供商
  inputCostUsdPerMtok?: number  // 输入价格 ($/百万tokens)
  outputCostUsdPerMtok?: number // 输出价格 ($/百万tokens)

  // Call 模式必需字段 (billingMode="call")
  amountUsd?: number          // 每次调用费用 (USD)
  callCount?: number          // 调用次数 (默认1)

  // 可选字段
  discountRate?: number       // 折扣率 (0-1, 默认1)
  description?: string        // 描述
  metadata?: Record<string, unknown>
}

interface ChargeWalletSuccessResponse {
  success: true
  data: {
    transactionId: string
    userId: string
    amountUsd: string        // 字符串保持精度
    newBalanceUsd: string
    billingMode: "token" | "call"
    createdAt: string
  }
}

interface ChargeWalletErrorResponse {
  success: false
  error: {
    code: string
    message: string
  }
}

type ChargeWalletResponse = ChargeWalletSuccessResponse | ChargeWalletErrorResponse

// ============================================
// 辅助函数
// ============================================

function createErrorResponse(
  code: keyof typeof ERROR_CODES,
  message: string,
  status: number,
  request: NextRequest
) {
  const response: ChargeWalletErrorResponse = {
    success: false,
    error: { code, message }
  }
  return createCorsResponse(response, { status }, request)
}

// ============================================
// API 处理器
// ============================================

// Handle preflight OPTIONS request
export async function OPTIONS(request: NextRequest) {
  return handleCorsOptions(request)
}

export async function POST(request: NextRequest) {
  const LOG_PREFIX = "[CHARGE-WALLET]"

  try {
    console.log(`${LOG_PREFIX} === CHARGE WALLET REQUEST ===`)

    // Step 1: Verify Machine Token
    const authHeader = request.headers.get("Authorization")
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      console.log(`${LOG_PREFIX} ERROR: Missing or invalid Authorization header`)
      return createErrorResponse(
        "AUTH_MISSING_HEADER",
        getErrorMessage("AUTH_MISSING_HEADER"),
        401,
        request
      )
    }

    const providedToken = authHeader.substring(7) // Remove 'Bearer ' prefix
    const machineToken = process.env.MACHINE_VERIFICATION_TOKEN
    if (!machineToken) {
      console.error(`${LOG_PREFIX} ERROR: MACHINE_VERIFICATION_TOKEN not configured`)
      return createErrorResponse(
        "INTERNAL_ERROR",
        "Server configuration error",
        500,
        request
      )
    }

    if (providedToken !== machineToken) {
      console.log(`${LOG_PREFIX} ERROR: Invalid machine verification token`)
      return createErrorResponse(
        "AUTH_INVALID_TOKEN",
        getErrorMessage("AUTH_INVALID_TOKEN"),
        401,
        request
      )
    }

    // Step 2: Parse request body
    let body: ChargeWalletRequest
    try {
      body = await request.json()
    } catch {
      console.log(`${LOG_PREFIX} ERROR: Invalid JSON body`)
      return createErrorResponse(
        "VALIDATION_ERROR",
        "Invalid JSON request body",
        400,
        request
      )
    }

    // Step 3: Validate required parameters
    const { userId, gameId, billingMode } = body
    if (!userId || !gameId || !billingMode) {
      console.log(`${LOG_PREFIX} ERROR: Missing required parameters`)
      return createErrorResponse(
        "MISSING_PARAMETERS",
        "Missing required parameters: userId, gameId, billingMode",
        400,
        request
      )
    }

    if (billingMode !== "token" && billingMode !== "call") {
      console.log(`${LOG_PREFIX} ERROR: Invalid billingMode: ${billingMode}`)
      return createErrorResponse(
        "VALIDATION_ERROR",
        "billingMode must be 'token' or 'call'",
        400,
        request
      )
    }

    // Step 4: Calculate cost based on billing mode
    let totalCostUsd: number
    const discountRate = body.discountRate ?? 1

    if (discountRate <= 0 || discountRate > 1) {
      console.log(`${LOG_PREFIX} ERROR: Invalid discountRate: ${discountRate}`)
      return createErrorResponse(
        "VALIDATION_ERROR",
        "discountRate must be between 0 (exclusive) and 1 (inclusive)",
        400,
        request
      )
    }

    if (billingMode === "token") {
      // Validate token mode parameters
      const {
        promptTokens,
        completionTokens,
        modelName,
        provider,
        inputCostUsdPerMtok,
        outputCostUsdPerMtok
      } = body

      if (
        promptTokens === undefined ||
        completionTokens === undefined ||
        !modelName ||
        !provider ||
        inputCostUsdPerMtok === undefined ||
        outputCostUsdPerMtok === undefined
      ) {
        console.log(`${LOG_PREFIX} ERROR: Missing token mode parameters`)
        return createErrorResponse(
          "MISSING_PARAMETERS",
          "Token mode requires: promptTokens, completionTokens, modelName, provider, inputCostUsdPerMtok, outputCostUsdPerMtok",
          400,
          request
        )
      }

      if (promptTokens < 0 || completionTokens < 0) {
        console.log(`${LOG_PREFIX} ERROR: Negative token counts`)
        return createErrorResponse(
          "VALIDATION_ERROR",
          "Token counts cannot be negative",
          400,
          request
        )
      }

      if (inputCostUsdPerMtok < 0 || outputCostUsdPerMtok < 0) {
        console.log(`${LOG_PREFIX} ERROR: Negative cost rates`)
        return createErrorResponse(
          "VALIDATION_ERROR",
          "Cost rates cannot be negative",
          400,
          request
        )
      }

      // Calculate using billing-utils
      const billingResult = calculateBillingUsd({
        inputCostUsdPerMtok,
        outputCostUsdPerMtok,
        usdCostPerCall: 0,
        billingMode: "token",
        billingEnabled: true,
        discountRate,
        promptTokens,
        completionTokens
      })

      totalCostUsd = billingResult.totalCostUsd
      console.log(`${LOG_PREFIX} Token mode: promptTokens=${promptTokens}, completionTokens=${completionTokens}, cost=$${totalCostUsd.toFixed(8)}`)

    } else {
      // billingMode === "call"
      const { amountUsd, callCount = 1 } = body

      if (amountUsd === undefined) {
        console.log(`${LOG_PREFIX} ERROR: Missing amountUsd for call mode`)
        return createErrorResponse(
          "MISSING_PARAMETERS",
          "Call mode requires: amountUsd",
          400,
          request
        )
      }

      if (amountUsd < 0) {
        console.log(`${LOG_PREFIX} ERROR: Negative amountUsd`)
        return createErrorResponse(
          "VALIDATION_ERROR",
          "amountUsd cannot be negative",
          400,
          request
        )
      }

      if (callCount < 1) {
        console.log(`${LOG_PREFIX} ERROR: Invalid callCount: ${callCount}`)
        return createErrorResponse(
          "VALIDATION_ERROR",
          "callCount must be at least 1",
          400,
          request
        )
      }

      totalCostUsd = amountUsd * callCount * discountRate
      console.log(`${LOG_PREFIX} Call mode: amountUsd=${amountUsd}, callCount=${callCount}, discountRate=${discountRate}, cost=$${totalCostUsd.toFixed(8)}`)
    }

    // Step 5: Check if game exists (to avoid FK constraint violation)
    // If game doesn't exist in our DB, we still allow the charge but with null game_id
    let validGameId: string | null = null
    try {
      const game = await getGame(gameId)
      validGameId = game ? gameId : null
      if (!game) {
        console.log(`${LOG_PREFIX} Game ${gameId} not found in database, proceeding with null game_id`)
      }
    } catch {
      console.log(`${LOG_PREFIX} Failed to check game existence, proceeding with null game_id`)
      validGameId = null
    }

    // Step 6: Charge the wallet
    const chargeOptions: ChargeOptions = {
      gameId: validGameId,  // null if game doesn't exist in DB
      // modelUsageId is omitted - no actual model_usage record exists for PlayKit charges
      modelName: body.modelName || "playkit-service",
      provider: body.provider || "playkit",
      promptTokens: body.promptTokens || 0,
      completionTokens: body.completionTokens || 0,
      totalTokens: (body.promptTokens || 0) + (body.completionTokens || 0),
      description: body.description || `PlayKit ${billingMode} charge`,
      useExclusiveFirst: !!validGameId, // Only use exclusive balance if game exists
      isDeveloperContext: false // PlayKit charges are player context
    }

    console.log(`${LOG_PREFIX} Charging wallet: userId=${userId}, amount=$${totalCostUsd.toFixed(8)}, gameId=${validGameId || 'null'}`)

    const chargeResult = await chargeWallet(userId, totalCostUsd, chargeOptions)

    if (!chargeResult.success) {
      console.log(`${LOG_PREFIX} ERROR: Charge failed - ${chargeResult.error}`)

      // Check if it's an insufficient credits error
      if (chargeResult.error?.includes("Insufficient balance")) {
        return createErrorResponse(
          "INSUFFICIENT_CREDITS",
          chargeResult.error,
          402,
          request
        )
      }

      return createErrorResponse(
        "INTERNAL_ERROR",
        chargeResult.error || "Failed to charge wallet",
        500,
        request
      )
    }

    // Step 7: Return success response
    const response: ChargeWalletSuccessResponse = {
      success: true,
      data: {
        transactionId: chargeResult.transactionId!,
        userId,
        amountUsd: totalCostUsd.toFixed(8),
        newBalanceUsd: chargeResult.newBalance.toFixed(8),
        billingMode,
        createdAt: new Date().toISOString()
      }
    }

    console.log(`${LOG_PREFIX} === SUCCESS === transactionId=${chargeResult.transactionId}`)
    return createCorsResponse(response, {}, request)

  } catch (error: unknown) {
    console.error(`${LOG_PREFIX} === ERROR ===`, error)
    await captureApiError(error, "/api/service/charge-wallet", "POST")

    return createErrorResponse(
      "INTERNAL_ERROR",
      error instanceof Error ? error.message : "Internal server error",
      500,
      request
    )
  }
}
