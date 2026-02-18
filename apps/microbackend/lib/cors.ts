import { NextRequest, NextResponse } from "next/server"

// 允许的域名列表
const ALLOWED_ORIGINS = [
  'https://space.playkit.com',
  'https://space.playkit.ai',
  'https://playkit.ai',
  'http://localhost:3000',
  'http://localhost:3001',
  'http://127.0.0.1:3000',
  'http://127.0.0.1:3001',
] as const

// 基础CORS配置
const BASE_CORS_HEADERS = {
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With, X-Game-Id',
  'Access-Control-Allow-Credentials': 'true',
  'Access-Control-Max-Age': '86400', // 24 hours
} as const

/**
 * 根据请求的Origin获取CORS头
 */
function getCorsHeaders(request?: NextRequest, allowAll = false): Record<string, string> {
  const origin = request?.headers.get('origin')

  if (allowAll) {
    return {
      ...BASE_CORS_HEADERS,
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Credentials': 'false',
    }
  }

  if (origin && ALLOWED_ORIGINS.includes(origin as any)) {
    return {
      ...BASE_CORS_HEADERS,
      'Access-Control-Allow-Origin': origin,
    }
  }

  return {
    ...BASE_CORS_HEADERS,
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Credentials': 'false',
  }
}

export function createCorsResponse(
  body?: any,
  init?: ResponseInit,
  request?: NextRequest,
  allowAll = false
): NextResponse {
  const headers = new Headers(init?.headers)

  const corsHeaders = getCorsHeaders(request, allowAll)
  Object.entries(corsHeaders).forEach(([key, value]) => {
    headers.set(key, value)
  })

  if (body !== undefined) {
    return NextResponse.json(body, {
      ...init,
      headers,
    })
  }

  return new NextResponse(null, {
    ...init,
    headers,
  })
}

export function handleCorsOptions(request?: NextRequest, allowAll = false): NextResponse {
  const corsHeaders = getCorsHeaders(request, allowAll)
  return new NextResponse(null, {
    status: 200,
    headers: corsHeaders,
  })
}

export function addCorsHeaders(response: NextResponse, request?: NextRequest, allowAll = false): NextResponse {
  const corsHeaders = getCorsHeaders(request, allowAll)
  Object.entries(corsHeaders).forEach(([key, value]) => {
    response.headers.set(key, value)
  })
  return response
}

export function createCorsHeaders(allowedMethods?: string[], request?: NextRequest, allowAll = false): Record<string, string> {
  const headers = getCorsHeaders(request, allowAll)

  if (allowedMethods) {
    headers['Access-Control-Allow-Methods'] = allowedMethods.join(', ')
  }

  return headers
}
