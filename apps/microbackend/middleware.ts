import { NextRequest, NextResponse } from "next/server"

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With, X-Game-Id',
  'Access-Control-Max-Age': '86400',
}

/**
 * Microbackend middleware — handles CORS for all API routes.
 * Authentication is handled per-route (Clerk for dashboard routes, Bearer token for runtime routes).
 */
export default function middleware(request: NextRequest) {
  // Handle CORS preflight
  if (request.method === 'OPTIONS') {
    return new NextResponse(null, { status: 200, headers: CORS_HEADERS })
  }

  // Add CORS headers to actual responses
  const response = NextResponse.next()
  Object.entries(CORS_HEADERS).forEach(([key, value]) => {
    response.headers.set(key, value)
  })
  return response
}

export const config = {
  matcher: [
    "/(api|trpc)(.*)",
  ],
}
