import { NextRequest, NextResponse } from "next/server"
import { auth } from "@clerk/nextjs/server"

interface SteamPartnerAppListResponse {
  applist: {
    apps: {
      app: Array<{
        appid: number
        app_type: string
        app_name: string
      }>
    }
  }
}

/**
 * POST /api/steam/validate-config
 *
 * Validates that a Steam Web API Key has access to a specific App ID.
 * Uses Steam Partner API to verify the key and check app ownership.
 *
 * This is called before saving Steam configuration to ensure the credentials are valid.
 */
export async function POST(request: NextRequest) {
  // Require authentication
  const { userId } = await auth()
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const body = await request.json()
    const { steamAppId, steamWebApiKey } = body

    // Validate required fields
    if (!steamAppId || typeof steamAppId !== "string") {
      return NextResponse.json(
        { valid: false, error: "Steam App ID is required" },
        { status: 400 }
      )
    }

    if (!steamWebApiKey || typeof steamWebApiKey !== "string") {
      return NextResponse.json(
        { valid: false, error: "Steam Web API Key is required" },
        { status: 400 }
      )
    }

    // Validate App ID format
    if (!/^\d+$/.test(steamAppId)) {
      return NextResponse.json(
        { valid: false, error: "Invalid App ID format" },
        { status: 400 }
      )
    }

    // Call Steam Partner API to get app list for this key
    const response = await fetch(
      `https://partner.steam-api.com/ISteamApps/GetPartnerAppListForWebAPIKey/v2/?key=${encodeURIComponent(steamWebApiKey)}`,
      {
        method: "GET",
        headers: {
          "Accept": "application/json",
        },
      }
    )

    if (!response.ok) {
      // Invalid API key or permission denied
      if (response.status === 403 || response.status === 401) {
        return NextResponse.json(
          { valid: false, error: "Invalid Steam Web API Key or insufficient permissions" },
          { status: 400 }
        )
      }
      return NextResponse.json(
        { valid: false, error: `Steam API error: ${response.status}` },
        { status: 502 }
      )
    }

    const data: SteamPartnerAppListResponse = await response.json()

    // Check if the app list contains our target App ID
    const targetAppId = parseInt(steamAppId, 10)
    const apps = data.applist?.apps?.app || []
    const matchedApp = apps.find(app => app.appid === targetAppId)

    if (!matchedApp) {
      return NextResponse.json({
        valid: false,
        error: `App ID ${steamAppId} is not associated with this API key`,
        availableApps: apps.slice(0, 10).map(app => ({
          appId: app.appid,
          name: app.app_name,
          type: app.app_type,
        })),
      }, { status: 400 })
    }

    // Validation successful
    return NextResponse.json({
      valid: true,
      app: {
        appId: matchedApp.appid,
        name: matchedApp.app_name,
        type: matchedApp.app_type,
      },
    })
  } catch (error) {
    console.error("Steam config validation error:", error)
    return NextResponse.json(
      { valid: false, error: "Failed to validate Steam configuration" },
      { status: 500 }
    )
  }
}
