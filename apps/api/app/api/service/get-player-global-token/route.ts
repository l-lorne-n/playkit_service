import { type NextRequest, NextResponse } from "next/server";
import { createGlobalPlayerToken } from "@playkit/db";
import { createCorsResponse, handleCorsOptions } from "@/lib/cors";
import { captureApiError } from "@playkit/common/sentry";
import { toISO8601 } from "@/lib/api-date-utils";

// Handle preflight OPTIONS request
export async function OPTIONS(request: NextRequest) {
  return handleCorsOptions(request);
}

export async function POST(request: NextRequest) {
  try {
    console.log(`[GET-PLAYER-TOKEN] === MACHINE TOKEN VERIFICATION REQUEST ===`);

    // Step 1: Extract Bearer token from Authorization header
    const authHeader = request.headers.get('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      console.log(`[GET-PLAYER-TOKEN] ERROR: Missing or invalid Authorization header`);
      return createCorsResponse(
        { success: false, error: "Missing or invalid Authorization header" },
        { status: 401 },
        request
      );
    }

    const providedToken = authHeader.substring(7); // Remove 'Bearer ' prefix

    // Step 2: Verify the token against MACHINE_VERIFICATION_TOKEN environment variable
    const machineToken = process.env.MACHINE_VERIFICATION_TOKEN;
    if (!machineToken) {
      console.log(`[GET-PLAYER-TOKEN] ERROR: MACHINE_VERIFICATION_TOKEN not configured`);
      return createCorsResponse(
        { success: false, error: "Server configuration error" },
        { status: 500 },
        request
      );
    }

    if (providedToken !== machineToken) {
      console.log(`[GET-PLAYER-TOKEN] ERROR: Invalid machine verification token`);
      return createCorsResponse(
        { success: false, error: "Invalid verification token" },
        { status: 401 },
        request
      );
    }

    // Step 3: Extract userId from request body
    const { userId } = await request.json();
    if (!userId) {
      console.log(`[GET-PLAYER-TOKEN] ERROR: Missing userId in request body`);
      return createCorsResponse(
        { success: false, error: "Missing userId parameter" },
        { status: 400 },
        request
      );
    }

    console.log(`[GET-PLAYER-TOKEN] Machine token verified, creating backend channel global player token for user: ${userId}`);

    // Step 4: Create global player token with backend channel (will revoke external channel tokens)
    // TODO [Recommendation 3]: 强制游戏绑定
    // 后端服务端点目前创建全局 token，应考虑是否需要游戏绑定
    // 'backend' channel 用于服务端认证，可能需要保留全局访问能力
    // 评估后决定是否需要修改
    const playerToken = await createGlobalPlayerToken(userId, 'backend');
    console.log(`[GET-PLAYER-TOKEN] Backend channel player token created: ${playerToken.id}`);

    console.log(`[GET-PLAYER-TOKEN] === SUCCESS ===`);
    return createCorsResponse({
      success: true,
      userId: userId,
      globalToken: playerToken.id, // Return as globalToken to match the request
      tokenName: playerToken.name,
      channel: playerToken.channel,
      createdAt: toISO8601(playerToken.created_at),
      expiresAt: toISO8601(playerToken.expires_at),
    }, {}, request);

  } catch (error: any) {
    console.log(`[GET-PLAYER-TOKEN] === ERROR ===`);
    console.error(`[GET-PLAYER-TOKEN] An error occurred:`, error);

    await captureApiError(error, "/api/service/get-player-global-token", "POST")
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