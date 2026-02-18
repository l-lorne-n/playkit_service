import { type NextRequest, NextResponse } from "next/server";
import { verifyToken } from "@clerk/backend";
import { createGlobalPlayerToken } from "@playkit/db";
import { getWallet } from "@playkit/db";
import { createCorsResponse, handleCorsOptions } from "@/lib/cors";
import { captureApiError } from "@playkit/common/sentry";
import { toISO8601 } from "@/lib/api-date-utils";

// Handle preflight OPTIONS request
export async function OPTIONS(request: NextRequest) {
  return handleCorsOptions(request);
}

/**
 * POST /api/auth/get-player-global-token
 *
 * 使用 Clerk token 认证获取 player global token。
 * 适用于同域名下的服务（如 playmimi.playkit.ai、space.playkit.ai）
 * 共享 PlayKit Clerk 认证的场景。
 *
 * 认证方式：Bearer {clerkToken}
 *
 * 响应：
 * - success: boolean
 * - userId: string
 * - globalToken: string (player token id)
 * - tokenName: string
 * - channel: string
 * - createdAt: string (ISO8601)
 * - expiresAt: string (ISO8601)
 */
export async function POST(request: NextRequest) {
  try {
    console.log(`[GET-PLAYER-TOKEN-AUTH] === CLERK TOKEN VERIFICATION REQUEST ===`);

    // Step 1: Extract Bearer token from Authorization header
    const authHeader = request.headers.get('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      console.log(`[GET-PLAYER-TOKEN-AUTH] ERROR: Missing or invalid Authorization header`);
      return createCorsResponse(
        { success: false, error: "Missing or invalid Authorization header" },
        { status: 401 },
        request
      );
    }

    const clerkToken = authHeader.substring(7); // Remove 'Bearer ' prefix

    // Step 2: Verify the Clerk token
    const secretKey = process.env.CLERK_SECRET_KEY;
    if (!secretKey) {
      console.log(`[GET-PLAYER-TOKEN-AUTH] ERROR: CLERK_SECRET_KEY not configured`);
      return createCorsResponse(
        { success: false, error: "Server configuration error" },
        { status: 500 },
        request
      );
    }

    let sessionClaims;
    try {
      sessionClaims = await verifyToken(clerkToken, { secretKey });
    } catch (verifyError) {
      console.log(`[GET-PLAYER-TOKEN-AUTH] ERROR: Invalid Clerk token`, verifyError);
      return createCorsResponse(
        { success: false, error: "Invalid or expired Clerk token" },
        { status: 401 },
        request
      );
    }

    if (!sessionClaims || !sessionClaims.sub) {
      console.log(`[GET-PLAYER-TOKEN-AUTH] ERROR: Clerk token missing user ID`);
      return createCorsResponse(
        { success: false, error: "Invalid Clerk token: missing user ID" },
        { status: 401 },
        request
      );
    }

    const userId = sessionClaims.sub;
    console.log(`[GET-PLAYER-TOKEN-AUTH] Clerk token verified for user: ${userId}`);

    // Step 3: Create global player token
    // 使用 'clerk_auth' channel 标识通过 Clerk 认证创建的 token
    const playerToken = await createGlobalPlayerToken(userId, 'clerk_auth');
    console.log(`[GET-PLAYER-TOKEN-AUTH] Player token created: ${playerToken.id}`);

    // Step 4: Get user's wallet balance
    const wallet = await getWallet(userId);
    const balanceUsd = wallet?.balance_usd ?? 0;
    console.log(`[GET-PLAYER-TOKEN-AUTH] User balance: $${balanceUsd}`);

    console.log(`[GET-PLAYER-TOKEN-AUTH] === SUCCESS ===`);
    return createCorsResponse({
      success: true,
      userId: userId,
      globalToken: playerToken.id,
      tokenName: playerToken.name,
      channel: playerToken.channel,
      balance: balanceUsd,
      createdAt: toISO8601(playerToken.created_at),
      expiresAt: toISO8601(playerToken.expires_at),
    }, {}, request);

  } catch (error: any) {
    console.log(`[GET-PLAYER-TOKEN-AUTH] === ERROR ===`);
    console.error(`[GET-PLAYER-TOKEN-AUTH] An error occurred:`, error);

    await captureApiError(error, "/api/auth/get-player-global-token", "POST");
    return createCorsResponse(
      {
        success: false,
        error: "Internal server error occurred.",
        message: error.message,
      },
      { status: 500 },
      request
    );
  }
}
