import { NextRequest, NextResponse } from "next/server"
import { auth } from "@clerk/nextjs/server"
import { getRedis } from "@playkit/common/redis"

interface SteamAppDetails {
  type: string  // "game", "demo", "dlc", etc.
  name: string
  steam_appid: number
  short_description: string
  header_image: string
  genres?: Array<{ id: string; description: string }>
  developers?: string[]
  publishers?: string[]
  release_date?: { coming_soon: boolean; date: string }
  fullgame?: { appid: string; name: string }  // For demos, reference to full game
}

export interface SteamAppDetailsResponse {
  valid: boolean
  appId: number
  name: string
  shortDescription: string
  headerImage: string
  genres: string[]
  developers: string[]
  publishers: string[]
  releaseDate: string | null
  comingSoon: boolean
  type: string
  fullGame?: { appId: string; name: string }  // For demos
  cached?: boolean  // Indicates if response was from cache
}

// Cache key prefix and TTL
const CACHE_PREFIX = "steam:app-details:"
const CACHE_TTL_SECONDS = 3600  // 1 hour

/**
 * GET /api/steam/app-details?appid=123456
 *
 * Fetches game information from Steam Store API for validation.
 * Used by the dashboard to verify Steam App IDs before saving.
 * Results are cached in Redis for 1 hour.
 */
export async function GET(request: NextRequest) {
  // Require authentication
  const { userId } = await auth()
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { searchParams } = new URL(request.url)
  const appId = searchParams.get("appid")

  // Validate App ID format
  if (!appId || !/^\d+$/.test(appId)) {
    return NextResponse.json(
      { error: "Invalid Steam App ID format. Must be a number.", valid: false },
      { status: 400 }
    )
  }

  try {
    // Check Redis cache first (best-effort)
    const cacheKey = `${CACHE_PREFIX}${appId}`
    try {
      const redis = getRedis()
      const cachedData = await redis.get(cacheKey)
      if (cachedData) {
        const parsed = JSON.parse(cachedData) as SteamAppDetailsResponse
        return NextResponse.json({ ...parsed, cached: true })
      }
    } catch (cacheError) {
      console.error("[STEAM] Redis cache read failed, fetching from Steam API:", cacheError)
    }

    // Cache miss or Redis unavailable - fetch from Steam Store API
    const response = await fetch(
      `https://store.steampowered.com/api/appdetails?appids=${appId}&l=english`,
      {
        headers: {
          'Accept': 'application/json',
        },
      }
    )

    if (!response.ok) {
      return NextResponse.json(
        { error: "Failed to fetch from Steam API", valid: false },
        { status: 502 }
      )
    }

    const data = await response.json()
    const appData = data[appId]

    // Check if app was found
    if (!appData?.success || !appData?.data) {
      // Cache negative result for shorter time (5 minutes, best-effort)
      try {
        const redis = getRedis()
        await redis.set(
          cacheKey,
          JSON.stringify({ valid: false, error: "App not found" }),
          "EX",
          300
        )
      } catch {}
      return NextResponse.json(
        { error: "App not found on Steam", valid: false },
        { status: 404 }
      )
    }

    const details: SteamAppDetails = appData.data

    // Build response
    const result: SteamAppDetailsResponse = {
      valid: true,
      appId: details.steam_appid,
      name: details.name,
      shortDescription: details.short_description || "",
      headerImage: details.header_image || "",
      genres: details.genres?.map(g => g.description) || [],
      developers: details.developers || [],
      publishers: details.publishers || [],
      releaseDate: details.release_date?.date || null,
      comingSoon: details.release_date?.coming_soon || false,
      type: details.type,
    }

    // Include full game reference for demos
    if (details.fullgame) {
      result.fullGame = {
        appId: details.fullgame.appid,
        name: details.fullgame.name,
      }
    }

    // Cache the result (best-effort)
    try {
      const redis = getRedis()
      await redis.set(cacheKey, JSON.stringify(result), "EX", CACHE_TTL_SECONDS)
    } catch {}

    return NextResponse.json({ ...result, cached: false })
  } catch (error) {
    console.error("Steam API error:", error)
    return NextResponse.json(
      { error: "Failed to verify Steam App ID", valid: false },
      { status: 500 }
    )
  }
}
