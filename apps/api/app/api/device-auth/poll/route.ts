/**
 * GET /api/device-auth/poll
 *
 * 轮询 Device Auth Session 状态
 * 需要 PKCE code_verifier 验证请求来源
 * 支持 CORS 以便浏览器环境调试和 Electron 应用使用
 */

import { NextRequest, NextResponse } from "next/server"
import {
  getDeviceAuthSession,
  updatePollTime,
  consumeSession,
} from "@/lib/device-auth/session"
import { verifyCodeChallenge } from "@/lib/oauth/pkce"
import { getTokenById } from "@playkit/db/operations/tokens"
import { getRefreshTokenByAccessToken, createRefreshToken } from "@playkit/db/operations/refresh-tokens"
import { TOKEN_CONFIG } from "@playkit/db/operations/token-config"
import { handleCorsOptions, createCorsResponse } from "@/lib/cors"
import { captureAuthError } from "@playkit/common/sentry"

// Handle preflight OPTIONS request
export async function OPTIONS(request: NextRequest) {
  return handleCorsOptions(request, true) // allowAll = true for SDK access
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const sessionId = searchParams.get('session_id')
    const codeVerifier = searchParams.get('code_verifier')

    // 验证必填参数
    if (!sessionId) {
      return createCorsResponse(
        { error: 'invalid_request', error_description: 'session_id is required' },
        { status: 400 },
        request,
        true
      )
    }

    if (!codeVerifier) {
      return createCorsResponse(
        { error: 'invalid_request', error_description: 'code_verifier is required' },
        { status: 400 },
        request,
        true
      )
    }

    // 获取 session
    const session = await getDeviceAuthSession(sessionId)

    if (!session) {
      return createCorsResponse(
        { error: 'invalid_request', error_description: 'Session not found' },
        { status: 404 },
        request,
        true
      )
    }

    // 验证 PKCE code_verifier
    const isValidPKCE = await verifyCodeChallenge(codeVerifier, session.code_challenge)
    if (!isValidPKCE) {
      return createCorsResponse(
        { error: 'invalid_grant', error_description: 'Invalid code_verifier' },
        { status: 400 },
        request,
        true
      )
    }

    // 检查 session 状态
    switch (session.status) {
      case 'pending': {
        // 检查是否过期
        if (new Date(session.expires_at) <= new Date()) {
          return createCorsResponse(
            { error: 'expired_token', error_description: 'Session has expired' },
            { status: 400 },
            request,
            true
          )
        }

        // 检查轮询间隔
        const pollResult = await updatePollTime(sessionId)
        if (!pollResult.ok) {
          return createCorsResponse(
            { error: 'slow_down', error_description: 'Polling too frequently' },
            { status: 400 },
            request,
            true
          )
        }

        // 仍在等待授权
        return createCorsResponse({
          status: 'pending',
          poll_interval: session.poll_interval_seconds,
        }, {}, request, true)
      }

      case 'authorized': {
        // 获取 token
        if (!session.token_id) {
          return createCorsResponse(
            { error: 'server_error', error_description: 'Token not found' },
            { status: 500 },
            request,
            true
          )
        }

        const token = await getTokenById(session.token_id)
        if (!token) {
          return createCorsResponse(
            { error: 'server_error', error_description: 'Token not found' },
            { status: 500 },
            request,
            true
          )
        }

        // 获取或创建 refresh token
        let refreshToken = await getRefreshTokenByAccessToken(token.id)
        if (!refreshToken) {
          refreshToken = await createRefreshToken(
            token.id,
            session.user_uuid!,
            session.game_id,
            'device_auth'
          )
        }

        // 标记 session 为已消费
        await consumeSession(sessionId)

        // 计算过期时间
        const expiresIn = token.expires_at
          ? Math.floor((new Date(token.expires_at).getTime() - Date.now()) / 1000)
          : TOKEN_CONFIG.ACCESS_TOKEN_EXPIRES_DAYS * 24 * 60 * 60

        const refreshExpiresIn = refreshToken.expires_at
          ? Math.floor((new Date(refreshToken.expires_at).getTime() - Date.now()) / 1000)
          : TOKEN_CONFIG.REFRESH_TOKEN_EXPIRES_DAYS * 24 * 60 * 60

        return createCorsResponse({
          status: 'authorized',
          access_token: token.id,
          token_type: 'Bearer',
          expires_in: expiresIn,
          refresh_token: refreshToken.id,
          refresh_expires_in: refreshExpiresIn,
          scope: token.scopes?.length ? token.scopes.join(" ") : session.scope,
        }, {}, request, true)
      }

      case 'denied':
        return createCorsResponse(
          { error: 'access_denied', error_description: 'User denied authorization' },
          { status: 400 },
          request,
          true
        )

      case 'expired':
        return createCorsResponse(
          { error: 'expired_token', error_description: 'Session has expired' },
          { status: 400 },
          request,
          true
        )

      case 'consumed':
        return createCorsResponse(
          { error: 'invalid_request', error_description: 'Session has already been consumed' },
          { status: 400 },
          request,
          true
        )

      default:
        return createCorsResponse(
          { error: 'server_error', error_description: 'Unknown session status' },
          { status: 500 },
          request,
          true
        )
    }

  } catch (error) {
    console.error('[device-auth/poll] Error:', error)
    await captureAuthError(error, "device_auth_poll")
    return createCorsResponse(
      { error: 'server_error', error_description: 'Internal server error' },
      { status: 500 },
      request,
      true
    )
  }
}
