import { NextRequest, NextResponse } from "next/server"
import { auth } from "@clerk/nextjs/server"
import { db, games } from "@playkit/db"
import { sql, eq, and } from "@playkit/db/orm"
import { updateGameSteamConfig, isGameOwner } from "@playkit/db"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"
import { getOwnerContext } from "@/utils/owner"

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ gameId: string }> }
) {
  try {
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.UNAUTHORIZED), code: ERROR_CODES.UNAUTHORIZED }, { status: 401 })
    }

    // Get owner context (organization or personal workspace)
    const { ownerId } = await getOwnerContext()

    const { gameId } = await context.params
    const body = await request.json()
    const {
      enable_steam_auth,
      steam_app_id,
      steam_web_api_key,
      // Content moderation settings
      enable_input_moderation,
      input_moderation_strategy,
      enable_output_moderation,
      output_moderation_strategy,
      billing_to,
      // Player AI access restriction
      block_player_ai_access
    } = body

    // Verify the owner has access to the game
    if (!(await isGameOwner(gameId, ownerId))) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.GAME_NOT_FOUND), code: ERROR_CODES.GAME_NOT_FOUND }, { status: 404 })
    }

    let hasUpdates = false

    // Handle Steam configuration update (App ID and API Key only, not enable/disable)
    if (steam_app_id !== undefined || steam_web_api_key !== undefined) {
      try {
        // If both App ID and API Key are provided, validate they are associated
        if (steam_app_id && steam_web_api_key) {
          const validationResponse = await fetch(
            `https://partner.steam-api.com/ISteamApps/GetPartnerAppListForWebAPIKey/v2/?key=${encodeURIComponent(steam_web_api_key)}`,
            {
              method: "GET",
              headers: { "Accept": "application/json" },
            }
          )

          if (!validationResponse.ok) {
            if (validationResponse.status === 403 || validationResponse.status === 401) {
              return NextResponse.json(
                { error: "Invalid Steam Web API Key or insufficient permissions" },
                { status: 400 }
              )
            }
            // Non-critical error, log and continue (Steam API might be temporarily unavailable)
            console.warn(`Steam Partner API returned ${validationResponse.status}, skipping validation`)
          } else {
            const validationData = await validationResponse.json()
            const apps = validationData.applist?.apps?.app || []
            const targetAppId = parseInt(steam_app_id, 10)
            const matchedApp = apps.find((app: any) => app.appid === targetAppId)

            if (!matchedApp) {
              return NextResponse.json(
                {
                  error: `App ID ${steam_app_id} is not associated with this API key. Please verify your Steam credentials.`,
                  availableApps: apps.slice(0, 5).map((app: any) => ({
                    appId: app.appid,
                    name: app.app_name,
                  })),
                },
                { status: 400 }
              )
            }
          }
        }

        await updateGameSteamConfig(gameId, ownerId, {
          steamAppId: steam_app_id,
          steamWebApiKey: steam_web_api_key
        })
        hasUpdates = true
      } catch (error: any) {
        console.error("Error updating Steam config:", error)
        return NextResponse.json(
          { error: error.message || "Failed to update Steam configuration" },
          { status: 500 }
        )
      }
    }

    // Reject attempts to change enable_steam_auth (admin-only operation)
    if (enable_steam_auth !== undefined) {
      return NextResponse.json(
        { error: "Enabling/disabling Steam authentication requires administrator privileges" },
        { status: 403 }
      )
    }

    // Handle content moderation settings update
    if (
      enable_input_moderation !== undefined ||
      input_moderation_strategy !== undefined ||
      enable_output_moderation !== undefined ||
      output_moderation_strategy !== undefined
    ) {
      try {
        // Validate strategy values
        const validStrategies = ['flag', 'error']
        if (input_moderation_strategy !== undefined && !validStrategies.includes(input_moderation_strategy)) {
          return NextResponse.json(
            { error: "Invalid input moderation strategy. Must be 'flag' or 'error'" },
            { status: 400 }
          )
        }
        if (output_moderation_strategy !== undefined && !validStrategies.includes(output_moderation_strategy)) {
          return NextResponse.json(
            { error: "Invalid output moderation strategy. Must be 'flag' or 'error'" },
            { status: 400 }
          )
        }

        // Update each field individually
        if (enable_input_moderation !== undefined) {
          await db.execute(sql`
            UPDATE games
            SET enable_input_moderation = ${enable_input_moderation}, updated_at = NOW()
            WHERE id = ${gameId}
          `)
          hasUpdates = true
        }
        if (input_moderation_strategy !== undefined) {
          await db.execute(sql`
            UPDATE games
            SET input_moderation_strategy = ${input_moderation_strategy}, updated_at = NOW()
            WHERE id = ${gameId}
          `)
          hasUpdates = true
        }
        if (enable_output_moderation !== undefined) {
          await db.execute(sql`
            UPDATE games
            SET enable_output_moderation = ${enable_output_moderation}, updated_at = NOW()
            WHERE id = ${gameId}
          `)
          hasUpdates = true
        }
        if (output_moderation_strategy !== undefined) {
          await db.execute(sql`
            UPDATE games
            SET output_moderation_strategy = ${output_moderation_strategy}, updated_at = NOW()
            WHERE id = ${gameId}
          `)
          hasUpdates = true
        }
      } catch (error: any) {
        console.error("Error updating content moderation settings:", error)
        return NextResponse.json(
          { error: error.message || "Failed to update content moderation settings" },
          { status: 500 }
        )
      }
    }

    // Handle billing_to update (who pays: player or developer)
    if (billing_to !== undefined) {
      if (!['player', 'developer'].includes(billing_to)) {
        return NextResponse.json(
          { error: "Invalid billing_to. Must be 'player' or 'developer'" },
          { status: 400 }
        )
      }

      await db.execute(sql`
        UPDATE games
        SET billing_to = ${billing_to}, updated_at = CURRENT_TIMESTAMP
        WHERE id = ${gameId} AND owner_id = ${ownerId}
      `)
      hasUpdates = true
    }

    // Handle block_player_ai_access update
    if (block_player_ai_access !== undefined) {
      if (typeof block_player_ai_access !== 'boolean') {
        return NextResponse.json(
          { error: "Invalid block_player_ai_access. Must be a boolean" },
          { status: 400 }
        )
      }

      await db.execute(sql`
        UPDATE games
        SET block_player_ai_access = ${block_player_ai_access}, updated_at = NOW()
        WHERE id = ${gameId}
      `)
      hasUpdates = true
    }

    if (!hasUpdates) {
      return NextResponse.json(
        { error: "No settings to update" },
        { status: 400 }
      )
    }

    // Fetch the latest game data to return
    const updatedGame = await db.execute(sql`
      SELECT * FROM games
      WHERE id = ${gameId} AND owner_id = ${ownerId}
    `)

    return NextResponse.json({
      success: true,
      game: updatedGame.rows[0]
    })
  } catch (error) {
    console.error("Error updating game settings:", error)
    await captureApiError(error, "/api/games/[gameId]/settings", "PATCH")
    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.FAILED_TO_UPDATE_GAME), code: ERROR_CODES.FAILED_TO_UPDATE_GAME },
      { status: 500 }
    )
  }
}
