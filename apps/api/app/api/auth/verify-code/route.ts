import { type NextRequest, NextResponse } from "next/server";
import { getVerificationSession, incrementAttempts, updateSessionWithUserId } from "@/lib/auth/verification-session";
import { createApiError } from "@playkit/common/errors";
import { handleCorsOptions, createCorsResponse } from "@/lib/cors";
import { verifyCode } from "@/lib/auth/verification-code";
import { findOrCreateUserByIdentifier } from "@/lib/auth/clerk-user-management";
import { createGlobalPlayerToken, createPlayerToken } from "@playkit/db";
import { createRefreshToken } from "@playkit/db";
import { getAccessTokenExpiresSec, getRefreshTokenExpiresSec } from "@playkit/db";
import { captureAuthError } from "@playkit/common/sentry";
import { toISO8601 } from "@/lib/api-date-utils";
// 注意：ensureNewUserBonus 已移除
// 首次登录赠金现在由 player-info 接口处理，每个游戏独立配置
// 参见: lib/db/game-bonus.ts

interface VerifyCodeRequest {
  sessionId: string;
  code: string;
}

export async function OPTIONS(request: NextRequest) {
  return handleCorsOptions(request)
}

export async function POST(request: NextRequest) {
  try {
    console.log(`[AUTH] Received verify-code request`);
    const { sessionId, code }: VerifyCodeRequest = await request.json();

    // --- Parameter Validation ---
    if (!sessionId || !code) {
      return createCorsResponse(
        createApiError("MISSING_PARAMETERS", "SessionId and code are required", 400),
        { status: 400 }
      );
    }

    // --- Get Session from DB ---
    const session = await getVerificationSession(sessionId);
    console.log(`[AUTH] Retrieved session: ${sessionId}`);

    if (!session) {
      return createCorsResponse(
        createApiError("INVALID_REQUEST", "Invalid, used, or expired session", 400),
        { status: 400 }
      );
    }

    if (session.is_used) {
      return createCorsResponse(
        createApiError("INVALID_REQUEST", "Session has already been used", 400),
        { status: 400 }
      );
    }

    // --- Attempt Limiting ---
    if (session.attempts >= session.max_attempts) {
      return createCorsResponse(
        createApiError("PROVIDER_RATE_LIMIT", "Too many verification attempts for this session", 429),
        { status: 429 }
      );
    }

    // --- Verify code_hash exists ---
    if (!session.code_hash) {
      console.error(`[AUTH] Session ${sessionId} missing code_hash - may be old format session`);
      return createCorsResponse(
        createApiError("INVALID_REQUEST", "Invalid session format", 400),
        { status: 400 }
      );
    }

    // --- Verify the code against the hash ---
    console.log(`[AUTH] Verifying code for session ${sessionId}`);
    const isCodeValid = await verifyCode(code, session.code_hash);

    if (!isCodeValid) {
      // Increment failed attempts
      await incrementAttempts(sessionId);
      console.warn(`[AUTH] Invalid code for session ${sessionId}`);
      return createCorsResponse(
        createApiError("INVALID_REQUEST", "Invalid verification code", 400),
        { status: 400 }
      );
    }

    console.log(`[AUTH] Code verified successfully for ${session.identifier_type}: ${session.identifier}`);

    // --- Find or Create Clerk User ---
    console.log(`[AUTH] Finding or creating Clerk user for ${session.identifier}`);

    let clerkUserId: string;
    let isNewUser = false;
    try {
      const result = await findOrCreateUserByIdentifier(
        session.identifier,
        session.identifier_type
      );
      clerkUserId = result.userId;
      isNewUser = result.isNewUser;
      console.log(`[AUTH] ${result.isNewUser ? 'Created new' : 'Found existing'} Clerk user: ${clerkUserId}`);
    } catch (error) {
      console.error(`[AUTH] Failed to find or create Clerk user:`, error);
      await captureAuthError(error, "clerk_user_create")
      return createCorsResponse(
        createApiError("PROVIDER_ERROR", "Failed to create or retrieve user", 500),
        { status: 500 }
      );
    }

    // 注意：首次登录赠金已移至 player-info 接口
    // 现在每个游戏可独立配置首次登录赠金和每日登录赠金
    // 参见: checkAndGrantWelcomeBonus() 和 checkAndGrantDailyBonus() in lib/db/game-bonus.ts

    // --- Update session with user ID and mark as used ---
    await updateSessionWithUserId(sessionId, clerkUserId);
    console.log(`[AUTH] Session ${sessionId} marked as used with userId: ${clerkUserId}`);

    // --- Create player token based on session type ---
    let playerToken;
    let channel: string;
    let refreshToken;
    const isLegacySession = !session.game_id;

    if (isLegacySession) {
      // Legacy flow: no game_id, create global token with deprecated channel
      console.log(`[AUTH] Creating legacy global player token for user: ${clerkUserId}`);
      channel = 'deprecated_nogameid_headless';
      playerToken = await createGlobalPlayerToken(clerkUserId, channel);
      console.log(`[AUTH] Legacy player token created: ${playerToken.id}`);
    } else {
      // New flow: game_id exists, create game-bound token
      console.log(`[AUTH] Creating game-bound player token for user: ${clerkUserId}, game: ${session.game_id}`);
      channel = 'game_headless';
      playerToken = await createPlayerToken(session.game_id!, clerkUserId, channel);
      console.log(`[AUTH] Game-bound player token created: ${playerToken.id}`);
    }

    // --- Create refresh token ---
    console.log(`[AUTH] Creating refresh token for access token: ${playerToken.id}`);
    refreshToken = await createRefreshToken(
      playerToken.id,
      clerkUserId,
      session.game_id || null,
      channel
    );
    console.log(`[AUTH] Refresh token created: ${refreshToken.id}`);

    console.log(`[AUTH] Verification successful - returning tokens`);

    return createCorsResponse({
      success: true,
      userId: clerkUserId,
      playerToken: playerToken.id,
      createdAt: toISO8601(playerToken.created_at),
      expiresAt: toISO8601(playerToken.expires_at),
      expiresIn: getAccessTokenExpiresSec(),
      refreshToken: refreshToken.id,
      refreshExpiresIn: getRefreshTokenExpiresSec(),
      gameId: session.game_id || null,
      _deprecated: isLegacySession ? true : undefined,
      globalToken: sessionId, // Deprecated: kept for backward compatibility
    });

  } catch (error) {
    console.error('[AUTH] Verify code error:', error);
    await captureAuthError(error, "verify_code")
    return createCorsResponse(
      createApiError("INTERNAL_ERROR", "Internal server error", 500),
      { status: 500 }
    );
  }
}
