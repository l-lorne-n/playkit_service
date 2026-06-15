/**
 * POST /api/device-auth/initiate
 *
 * 创建 Device Auth Session，返回 auth_url 供 SDK 打开浏览器
 * 支持 CORS 以便浏览器环境调试和 Electron 应用使用
 *
 * 支持 Registered Client auto-consent:
 * - 提供有效的 client_id + client_secret 可跳过用户确认直接返回 token
 */

import { NextRequest, NextResponse } from "next/server"
import { createDeviceAuthSession } from "@/lib/device-auth/session"
import { getGameById } from "@playkit/db"
import { SCOPES } from "@/lib/auth/scope"
import {
  scopesAreClientDistributable,
  parseScopeRequest,
  formatScopeList,
  scopeSetRequiresOwnership,
} from "@playkit/auth/scopes"
import { handleCorsOptions, createCorsResponse } from "@/lib/cors"
import { captureAuthError } from "@playkit/common/sentry"
import { getRegisteredClient, verifyClientSecret, canAutoConsent } from "@/lib/registered-clients"
import { createPlayerToken, createDeveloperTokenWithExpiry } from "@playkit/db"
import { createRefreshToken } from "@playkit/db"

// Handle preflight OPTIONS request
export async function OPTIONS(request: NextRequest) {
  return handleCorsOptions(request, true) // allowAll = true for SDK access
}

// 获取客户端 IP
function getClientIp(request: NextRequest): string | undefined {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    undefined
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const {
      game_id,
      code_challenge,
      code_challenge_method = 'S256',
      scope: rawScope = SCOPES.PLAYER_PLAY,
      client_id,       // 来源客户端标识
      client_secret,   // 客户端密钥（用于 auto-consent）
    } = body

    // Parse + validate the requested scope set (RFC6749 space-delimited or array).
    // parseScopeRequest fails closed (returns null) on empty/invalid input.
    const scopeList = parseScopeRequest(rawScope)
    if (!scopeList) {
      return createCorsResponse(
        { error: 'invalid_scope', error_description: `Invalid scope: ${rawScope}` },
        { status: 400 },
        request,
        true
      )
    }
    // Normalized space-delimited string stored in the session and echoed back.
    const scope = formatScopeList(scopeList)

    // The global (no game_id) flow is developer-class only.
    const isGlobalDeveloperScope = !game_id && scopeSetRequiresOwnership(scopeList)

    // 验证必填参数 - game_id is optional only for global developer scope
    if (!game_id && !isGlobalDeveloperScope) {
      return createCorsResponse(
        { error: 'invalid_request', error_description: 'game_id is required (except for developer:full scope)' },
        { status: 400 },
        request,
        true
      )
    }

    if (!code_challenge) {
      return createCorsResponse(
        { error: 'invalid_request', error_description: 'code_challenge is required' },
        { status: 400 },
        request,
        true
      )
    }

    if (code_challenge_method !== 'S256') {
      return createCorsResponse(
        { error: 'invalid_request', error_description: 'Only S256 code_challenge_method is supported' },
        { status: 400 },
        request,
        true
      )
    }

    // For game-specific scope, verify game exists and is not suspended
    let game: Awaited<ReturnType<typeof getGameById>> = null
    if (game_id) {
      game = await getGameById(game_id)
      if (!game) {
        return createCorsResponse(
          { error: 'invalid_request', error_description: 'Game not found' },
          { status: 404 },
          request,
          true
        )
      }

      if (game.is_suspended) {
        return createCorsResponse(
          { error: 'access_denied', error_description: 'Game is suspended' },
          { status: 403 },
          request,
          true
        )
      }
    }

    // === Registered Client Auto-Consent 检查 ===
    if (client_id && client_secret) {
      // 验证 client_secret
      const isValidSecret = await verifyClientSecret(client_id, client_secret)

      if (!isValidSecret) {
        return createCorsResponse(
          { error: 'invalid_client', error_description: 'Invalid client credentials' },
          { status: 401 },
          request,
          true
        )
      }

      // 检查是否可以 auto-consent
      const autoConsentCheck = await canAutoConsent(client_id, game_id, scope)

      if (autoConsentCheck.allowed) {
        // 不支持 Global Developer Scope 的 auto-consent（需要用户身份）
        if (isGlobalDeveloperScope) {
          return createCorsResponse(
            { error: 'invalid_request', error_description: 'Global developer scope requires user authentication' },
            { status: 400 },
            request,
            true
          )
        }

        // 直接创建 token，跳过用户确认
        const requiresOwnership = scopeSetRequiresOwnership(scopeList)
        let token

        if (requiresOwnership) {
          token = await createDeveloperTokenWithExpiry(
            game_id,
            'auto_consent',  // 特殊标记，表示非用户创建
            'auto_consent',
            scopeList,
            game?.owner_id,
            undefined,
            client_id
          )
        } else {
          // Non-developer scopes become client-distributed keys — keep them
          // within the distributable allowlist (developer:full is gated by
          // canAutoConsent / allowed_scopes, not by the allowlist).
          if (!scopesAreClientDistributable(scopeList)) {
            return createCorsResponse(
              { error: 'invalid_scope', error_description: 'This scope cannot be issued to a distributable key' },
              { status: 403 },
              request,
              true
            )
          }
          token = await createPlayerToken(
            game_id,
            'auto_consent',
            'auto_consent',
            scopeList,
            client_id
          )
        }

        // 创建 refresh token
        const refreshToken = await createRefreshToken(
          token.id,
          'auto_consent',
          game_id,
          'auto_consent'
        )

        // 计算过期时间
        const expiresIn = token.expires_at
          ? Math.floor((new Date(token.expires_at).getTime() - Date.now()) / 1000)
          : 604800  // 7 days

        const refreshExpiresIn = refreshToken.expires_at
          ? Math.floor((new Date(refreshToken.expires_at).getTime() - Date.now()) / 1000)
          : 2592000  // 30 days

        console.log(`[device-auth/initiate] Auto-consent granted for client: ${client_id}`)

        return createCorsResponse({
          access_token: token.id,
          token_type: 'Bearer',
          expires_in: expiresIn,
          refresh_token: refreshToken.id,
          refresh_expires_in: refreshExpiresIn,
          scope: scope,
          auto_consented: true,
        }, {}, request, true)
      }
      // 如果不能 auto-consent，继续正常流程（记录 client_id）
    }

    // === 正常流程：仅有 client_id 无 secret，或 auto-consent 不允许 ===

    // 创建 session (game_id can be null for global developer scope)
    const session = await createDeviceAuthSession({
      gameId: game_id || null,
      codeChallenge: code_challenge,
      codeChallengeMethod: code_challenge_method,
      scope,
      clientIp: getClientIp(request),
      clientUserAgent: request.headers.get('user-agent') || undefined,
      clientId: client_id,  // 记录来源客户端
      sdkType: request.headers.get('x-sdk-type') || undefined,
    })

    // 构建授权 URL（指向 account app）
    const baseUrl = process.env.NEXT_PUBLIC_AUTHENTICATOR_URL || process.env.NEXT_PUBLIC_APP_URL || 'https://authenticator.playkit.ai'
    const authUrl = `${baseUrl}/oauth/authorize?` + new URLSearchParams({
      session_id: session.id,
      flow: 'device',  // 标记为 device auth 流程
    }).toString()

    // 计算过期时间（秒）
    const expiresIn = Math.floor(
      (new Date(session.expires_at).getTime() - Date.now()) / 1000
    )

    return createCorsResponse({
      session_id: session.id,
      auth_url: authUrl,
      expires_in: expiresIn,
      poll_interval: session.poll_interval_seconds,
      game: game ? {
        id: game.id,
        name: game.name,
        icon: game.icon || null,
        description: game.description || null,
      } : null,
    }, {}, request, true)

  } catch (error) {
    console.error('[device-auth/initiate] Error:', error)
    await captureAuthError(error, "device_auth_initiate")
    return createCorsResponse(
      { error: 'server_error', error_description: 'Internal server error' },
      { status: 500 },
      request,
      true
    )
  }
}
