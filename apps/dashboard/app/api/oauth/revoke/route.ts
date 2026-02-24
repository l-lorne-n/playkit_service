import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { deleteToken } from '@playkit/db/operations/tokens';
import { handleCorsOptions, createCorsResponse } from '@/lib/cors';

/**
 * POST /api/oauth/revoke
 * Revoke an access token
 *
 * Allows users to revoke their OAuth tokens
 */

export async function OPTIONS(request: NextRequest) {
  return handleCorsOptions(request);
}

export async function POST(request: NextRequest) {
  try {
    const { userId } = await auth();

    if (!userId) {
      return createCorsResponse(
        {
          error: 'unauthorized',
          error_description: 'User not authenticated',
        },
        { status: 401 }
      );
    }

    const { token } = await request.json();

    if (!token) {
      return createCorsResponse(
        {
          error: 'invalid_request',
          error_description: 'token parameter is required',
        },
        { status: 400 }
      );
    }

    console.log('[OAuth Revoke] Revoking token for user:', userId);

    // Revoke the token
    await deleteToken(token, userId);

    console.log('[OAuth Revoke] Token revoked successfully');

    return createCorsResponse({
      success: true,
    });
  } catch (error) {
    console.error('[OAuth Revoke] Error:', error);

    // Even if revocation fails, return success per OAuth 2.0 spec
    // (clients shouldn't rely on error responses from revoke endpoint)
    return createCorsResponse({
      success: true,
    });
  }
}
