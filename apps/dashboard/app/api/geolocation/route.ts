import { type NextRequest, NextResponse } from "next/server"
import { geolocation } from "@vercel/functions"
import { USD_TO_CNY_DISPLAY_RATE } from "@/lib/currency-display"

/**
 * GET /api/geolocation
 * Detect user region and return currency display settings
 */
export async function GET(request: NextRequest) {
  try {
    const geo = geolocation(request)
    const isChina = geo.country === "CN"

    return NextResponse.json({
      country: geo.country || null,
      city: geo.city || null,
      isChina,
      showCnyEstimate: isChina,
      displayCurrency: "usd",
      exchangeRate: isChina ? USD_TO_CNY_DISPLAY_RATE : null,
    })
  } catch (error) {
    console.error("Geolocation detection failed:", error)
    return NextResponse.json({
      country: null,
      city: null,
      isChina: false,
      showCnyEstimate: false,
      displayCurrency: "usd",
      exchangeRate: null,
    })
  }
}
