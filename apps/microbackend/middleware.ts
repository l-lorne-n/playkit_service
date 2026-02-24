import { clerkMiddleware } from "@clerk/nextjs/server"
import { NextResponse } from "next/server"

const ALLOWED_ORIGINS = new Set([
  'https://dashboard.playkit.ai',
  'https://admin.playkit.ai',
  'https://player.playkit.ai',
  'https://api.playkit.ai',
  'http://localhost:3000',
  'http://localhost:3001',
  'http://localhost:3002',
])

function getCorsHeaders(origin: string | null) {
  const allowedOrigin = origin && ALLOWED_ORIGINS.has(origin) ? origin : ''
  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With, X-Game-Id',
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Max-Age': '86400',
  }
}

/**
 * Microbackend middleware — Clerk auth + CORS for all API routes.
 * Clerk is needed so route handlers can call auth() for developer-facing endpoints.
 * Runtime endpoints (Bearer token auth) simply don't call auth().
 */
export default clerkMiddleware(async (_auth, request) => {
  const origin = request.headers.get('origin')
  const corsHeaders = getCorsHeaders(origin)

  // Handle CORS preflight
  if (request.method === 'OPTIONS') {
    return new NextResponse(null, { status: 200, headers: corsHeaders })
  }

  // Add CORS headers to actual responses
  const response = NextResponse.next()
  Object.entries(corsHeaders).forEach(([key, value]) => {
    response.headers.set(key, value)
  })
  return response
})

export const config = {
  matcher: [
    "/(api|trpc)(.*)",
  ],
}
