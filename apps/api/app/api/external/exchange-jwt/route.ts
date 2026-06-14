/**
 * @deprecated LEGACY AUTH — DO NOT BUILD ON THIS.
 *
 * Clerk-JWT (or verification sessionId) → global player-token exchange.
 * Superseded by device-auth (PKCE) for SDK clients and the machine-token mint
 * path for first-party portals. The current JS/Unity/Godot/Unreal SDKs no
 * longer call this endpoint (the exchange-jwt flow was removed from them).
 * Kept ONLY for backward compatibility with already-shipped game builds —
 * remove once that traffic drains to zero. New code must use device-auth.
 */
import { type NextRequest, NextResponse } from "next/server";
import { createClerkClient } from "@clerk/backend";
import { createGlobalPlayerToken } from "@playkit/db";
import { createCorsResponse, handleCorsOptions } from "@/lib/cors";
import { getSessionForTokenExchange } from "@/lib/auth/verification-session";
import { captureAuthError } from "@playkit/common/sentry";
import { toISO8601 } from "@/lib/api-date-utils";

// It's slightly more performant to create the client outside the handler
// if your environment supports it (e.g., Vercel Edge/Node.js).
const clerkClient = createClerkClient({
    secretKey: process.env.CLERK_SECRET_KEY,
    publishableKey: process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
});

// Handle preflight OPTIONS request
export async function OPTIONS(request: NextRequest) {
  return handleCorsOptions(request);
}

export async function POST(request: NextRequest) {
  try {
    console.log(`[EXCHANGE-TOKEN] === TOKEN EXCHANGE REQUEST ===`);

    // Get Authorization header
    const authHeader = request.headers.get('authorization');
    console.log(`[EXCHANGE-TOKEN] Authorization header present: ${!!authHeader}`);

    let userId: string | null = null;
    let authMethod: 'clerk_jwt' | 'session_id' | null = null;

    // Try Method 1: Check if it's a verification sessionId (new flow)
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.substring(7); // Remove 'Bearer '

      // Check if this looks like a UUID (verification sessionId)
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      if (uuidRegex.test(token)) {
        console.log(`[EXCHANGE-TOKEN] Token appears to be a verification sessionId, checking...`);

        const session = await getSessionForTokenExchange(token);
        if (session && session.clerk_user_id) {
          userId = session.clerk_user_id;
          authMethod = 'session_id';
          console.log(`[EXCHANGE-TOKEN] Authenticated via sessionId: ${userId}`);
        } else {
          console.log(`[EXCHANGE-TOKEN] SessionId not found or invalid`);
        }
      }
    }

    // Try Method 2: Clerk JWT authentication (old flow, for backward compatibility)
    if (!userId) {
      console.log(`[EXCHANGE-TOKEN] Attempting Clerk JWT authentication...`);
      const authResult = await clerkClient.authenticateRequest(request);

      if (authResult.isAuthenticated) {
        userId = authResult.toAuth().userId;
        authMethod = 'clerk_jwt';
        console.log(`[EXCHANGE-TOKEN] Authenticated via Clerk JWT: ${userId}`);
      } else {
        console.log(`[EXCHANGE-TOKEN] Clerk JWT authentication failed`);
        console.log(`[EXCHANGE-TOKEN] Reason: ${authResult.reason || 'No reason provided'}`);
      }
    }

    // Check if either authentication method succeeded
    if (!userId) {
      console.log(`[EXCHANGE-TOKEN] ERROR: User not authenticated via any method`);
      console.log(`[EXCHANGE-TOKEN] Request URL: ${request.url}`);
      console.log(`[EXCHANGE-TOKEN] Request headers:`, Object.fromEntries(request.headers.entries()));
      return createCorsResponse(
        {
          success: false,
          error: "Authentication failed",
          message: "Invalid or missing authentication token"
        },
        { status: 401 },
        request
      );
    }

    console.log(`[EXCHANGE-TOKEN] Authenticated user ID: ${userId} (method: ${authMethod})`);
    
    // Step 4: Your existing business logic.
    // TODO [Recommendation 3]: 强制游戏绑定
    // 此端点创建的全局 token 使用废弃的 'external' channel
    // 应修改为接受 gameId 参数，创建游戏绑定的 token
    // 迁移步骤:
    // 1. 添加可选 gameId 参数
    // 2. 如果提供 gameId，使用 createPlayerToken 创建游戏绑定 token
    // 3. 后期将 gameId 改为必填参数
    console.log(`[EXCHANGE-TOKEN] Creating global player token for user: ${userId}`);
    const playerToken = await createGlobalPlayerToken(userId);
    console.log(`[EXCHANGE-TOKEN] Player token created: ${playerToken.id}`);

    console.log(`[EXCHANGE-TOKEN] === SUCCESS ===`);
    return createCorsResponse({
      success: true,
      userId: userId,
      playerToken: playerToken.id,
      tokenName: playerToken.name,
      createdAt: toISO8601(playerToken.created_at),
      expiresAt: toISO8601(playerToken.expires_at),
    }, {}, request);

  } catch (error: any) {
    console.log(`[EXCHANGE-TOKEN] === ERROR ===`);
    console.error(`[EXCHANGE-TOKEN] An error occurred:`, error);
    await captureAuthError(error, "exchange_jwt");

    // This will catch any errors during authentication or database operations.
    return createCorsResponse(
      {
        success: false,
        error: "Authentication failed or an internal server error occurred.",
        message: error.message,
      },
      { status: 500 }, // Using 500 for a general server-side catch-all
      request
    );
  }
}