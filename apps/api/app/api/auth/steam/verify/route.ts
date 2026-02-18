import { type NextRequest, NextResponse } from "next/server"
import { createClerkClient } from "@clerk/nextjs/server"
import { createPlayerToken } from "@playkit/db"
import { getGameById, getGameSteamConfig } from "@playkit/db"
import { isSteamChannel } from "@playkit/db"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureAuthError } from "@playkit/common/sentry"
import { toISO8601 } from "@/lib/api-date-utils"

const clerkClient = createClerkClient({
  secretKey: process.env.CLERK_SECRET_KEY,
  publishableKey: process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
})

interface SteamAuthTicketResponse {
  response: {
    params: {
      result: string // "OK" if valid
      steamid?: string // SteamID64 format
      ownersteamid?: string // Owner of the game license
      vacbanned?: boolean
      publisherbanned?: boolean
    }
    error?: {
      errorcode: number
      errordesc: string
    }
  }
}

/**
 * 验证Steam Session Ticket
 * @param ticket - HEX编码的Session Ticket
 * @param appId - Steam App ID
 * @param webApiKey - Steam Web API Key
 */
async function verifySteamTicket(
  ticket: string,
  appId: string,
  webApiKey: string,
): Promise<{ success: boolean; steamId?: string; error?: string }> {
  try {
    console.log(`[STEAM-AUTH] Verifying ticket for App ID: ${appId}`)

    const url = new URL("https://api.steampowered.com/ISteamUserAuth/AuthenticateUserTicket/v1/")
    url.searchParams.append("key", webApiKey)
    url.searchParams.append("appid", appId)
    url.searchParams.append("ticket", ticket)

    const response = await fetch(url.toString(), {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
      },
    })

    if (!response.ok) {
      console.error(`[STEAM-AUTH] Steam API HTTP error: ${response.status}`)
      return {
        success: false,
        error: `Steam API returned status ${response.status}`,
      }
    }

    const data: SteamAuthTicketResponse = await response.json()

    console.log(`[STEAM-AUTH] Steam API response:`, JSON.stringify(data, null, 2))

    if (data.response.error) {
      console.error(`[STEAM-AUTH] Steam API error:`, data.response.error)
      return {
        success: false,
        error: data.response.error.errordesc || "Steam ticket validation failed",
      }
    }

    if (data.response.params.result === "OK" && data.response.params.steamid) {
      console.log(`[STEAM-AUTH] Ticket verified successfully for Steam ID: ${data.response.params.steamid}`)
      return {
        success: true,
        steamId: data.response.params.steamid,
      }
    }

    console.error(`[STEAM-AUTH] Unexpected response result: ${data.response.params.result}`)
    return {
      success: false,
      error: "Invalid ticket or unexpected response",
    }
  } catch (error: any) {
    console.error(`[STEAM-AUTH] Error verifying Steam ticket:`, error)
    await captureAuthError(error, "steam_ticket_verify")
    return {
      success: false,
      error: error.message || "Failed to verify Steam ticket",
    }
  }
}

/**
 * 检查Steam用户是否拥有指定游戏
 * @param steamId - Steam ID (64-bit format)
 * @param appId - Steam App ID
 * @param webApiKey - Steam Web API Key
 */
async function checkSteamAppOwnership(
  steamId: string,
  appId: string,
  webApiKey: string,
): Promise<boolean> {
  try {
    console.log(`[STEAM-OWNERSHIP] Checking ownership for Steam ID: ${steamId}, App ID: ${appId}`)

    const url = new URL("https://api.steampowered.com/ISteamUser/CheckAppOwnership/v2/")
    url.searchParams.append("key", webApiKey)
    url.searchParams.append("steamid", steamId)
    url.searchParams.append("appid", appId)

    const response = await fetch(url.toString(), {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
      },
    })

    if (!response.ok) {
      console.error(`[STEAM-OWNERSHIP] Steam API HTTP error: ${response.status}`)
      return false
    }

    const data = await response.json()
    console.log(`[STEAM-OWNERSHIP] Ownership response:`, JSON.stringify(data, null, 2))

    const ownsApp = data.appownership?.ownsapp === true
    console.log(`[STEAM-OWNERSHIP] User ${ownsApp ? "owns" : "does not own"} the game`)

    return ownsApp
  } catch (error: any) {
    console.error(`[STEAM-OWNERSHIP] Error checking ownership:`, error)
    await captureAuthError(error, "steam_ownership_check", steamId)
    return false
  }
}

/**
 * 查找或创建Steam用户
 * @param steamId - Steam ID (64-bit format)
 */
async function findOrCreateSteamUser(steamId: string): Promise<{ userId: string; created: boolean }> {
  const username = `steam_${steamId}`

  try {
    // 尝试通过username查找现有用户
    console.log(`[STEAM-AUTH] Searching for existing user with username: ${username}`)
    const existingUsers = await clerkClient.users.getUserList({
      username: [username],
      limit: 1,
    })

    if (existingUsers.data.length > 0) {
      const user = existingUsers.data[0]
      console.log(`[STEAM-AUTH] Found existing user: ${user.id}`)
      return {
        userId: user.id,
        created: false,
      }
    }

    // 用户不存在，创建新用户
    console.log(`[STEAM-AUTH] Creating new user with username: ${username}`)
    const newUser = await clerkClient.users.createUser({
      username,
      publicMetadata: {
        role: "player",
        steam_id: steamId,
        auth_method: "steam",
      },
    })

    console.log(`[STEAM-AUTH] Created new user: ${newUser.id}`)
    return {
      userId: newUser.id,
      created: true,
    }
  } catch (error: any) {
    console.error(`[STEAM-AUTH] Error finding/creating user:`, error)
    await captureAuthError(error, "steam_user_create", steamId)
    throw new Error(`Failed to find or create user: ${error.message}`)
  }
}

export async function POST(request: NextRequest) {
  try {
    console.log(`[STEAM-AUTH] === STEAM AUTHENTICATION REQUEST ===`)

    const body = await request.json()
    const { ticket, gameId } = body

    // 验证请求参数
    if (!ticket || typeof ticket !== "string") {
      console.error(`[STEAM-AUTH] Missing or invalid ticket`)
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.STEAM_TICKET_REQUIRED), code: ERROR_CODES.STEAM_TICKET_REQUIRED }, { status: 400 })
    }

    if (!gameId || typeof gameId !== "string") {
      console.error(`[STEAM-AUTH] Missing or invalid gameId`)
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.GAME_ID_REQUIRED), code: ERROR_CODES.GAME_ID_REQUIRED }, { status: 400 })
    }

    console.log(`[STEAM-AUTH] Request for game: ${gameId}`)

    // 验证游戏存在且是Steam渠道类型
    const game = await getGameById(gameId)
    if (!game) {
      console.error(`[STEAM-AUTH] Game not found: ${gameId}`)
      return NextResponse.json({ error: "Game not found", code: ERROR_CODES.GAME_NOT_FOUND }, { status: 404 })
    }

    // 检查是否是Steam渠道类型 (steam_release, steam_demo, steam_playtest)
    if (game.channel_type && !isSteamChannel(game.channel_type)) {
      console.error(`[STEAM-AUTH] Game is not a Steam channel: ${game.channel_type}`)
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.STEAM_AUTH_NOT_ENABLED), code: ERROR_CODES.STEAM_AUTH_NOT_ENABLED }, { status: 400 })
    }

    // 获取游戏的Steam配置
    const steamConfig = await getGameSteamConfig(gameId)
    if (!steamConfig) {
      console.error(`[STEAM-AUTH] Steam authentication not enabled for game: ${gameId}`)
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.STEAM_AUTH_NOT_ENABLED), code: ERROR_CODES.STEAM_AUTH_NOT_ENABLED }, { status: 400 })
    }

    if (!steamConfig.steamAppId || !steamConfig.steamWebApiKey) {
      console.error(`[STEAM-AUTH] Invalid Steam configuration for game: ${gameId}`)
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.INVALID_STEAM_CONFIG), code: ERROR_CODES.INVALID_STEAM_CONFIG }, { status: 500 })
    }

    console.log(`[STEAM-AUTH] Using Steam App ID: ${steamConfig.steamAppId}`)

    // 验证Steam Session Ticket
    const verificationResult = await verifySteamTicket(ticket, steamConfig.steamAppId, steamConfig.steamWebApiKey)

    if (!verificationResult.success || !verificationResult.steamId) {
      console.error(`[STEAM-AUTH] Ticket verification failed: ${verificationResult.error}`)
      return NextResponse.json(
        {
          error: "Steam ticket verification failed",
          details: verificationResult.error,
        },
        { status: 401 },
      )
    }

    const steamId = verificationResult.steamId
    console.log(`[STEAM-AUTH] Verified Steam ID: ${steamId}`)

    // 检查游戏所有权
    console.log(`[STEAM-AUTH] Checking game ownership...`)
    const ownsGame = await checkSteamAppOwnership(steamId, steamConfig.steamAppId, steamConfig.steamWebApiKey)

    if (!ownsGame) {
      console.error(`[STEAM-AUTH] User ${steamId} does not own the game (App ID: ${steamConfig.steamAppId})`)
      return NextResponse.json(
        {
          error: "User does not own the game",
          code: ERROR_CODES.STEAM_GAME_NOT_OWNED,
        },
        { status: 403 },
      )
    }
    console.log(`[STEAM-AUTH] Ownership verified for Steam ID: ${steamId}`)

    // 查找或创建用户
    const { userId, created } = await findOrCreateSteamUser(steamId)
    console.log(`[STEAM-AUTH] User ${created ? "created" : "found"}: ${userId}`)

    // 创建游戏绑定的Player Token (使用'steam' channel)
    console.log(`[STEAM-AUTH] Creating game-bound player token for user: ${userId}, game: ${gameId}`)
    const playerToken = await createPlayerToken(gameId, userId, "steam")
    console.log(`[STEAM-AUTH] Player token created: ${playerToken.id}`)

    console.log(`[STEAM-AUTH] === SUCCESS ===`)
    return NextResponse.json({
      success: true,
      userId,
      steamId,
      userCreated: created,
      playerToken: playerToken.id,
      tokenName: playerToken.name,
      expiresAt: toISO8601(playerToken.expires_at),
    })
  } catch (error: any) {
    console.error(`[STEAM-AUTH] === ERROR ===`, error)
    await captureAuthError(error, "steam_auth")
    return NextResponse.json(
      {
        success: false,
        error: "Authentication failed",
        message: error.message,
      },
      { status: 500 },
    )
  }
}
