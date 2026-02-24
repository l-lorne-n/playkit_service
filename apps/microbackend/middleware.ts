import { clerkMiddleware } from "@clerk/nextjs/server"
import { NextRequest, NextResponse } from "next/server"

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With, X-Game-Id',
  'Access-Control-Max-Age': '86400',
}

/**
 * Microbackend middleware — Clerk auth + CORS for all API routes.
 * Clerk is needed so route handlers can call auth() for developer-facing endpoints.
 * Runtime endpoints (Bearer token auth) simply don't call auth().
 */
export default clerkMiddleware(async (_auth, request) => {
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
})

export const config = {
  matcher: [
    "/(api|trpc)(.*)",
  ],
}
