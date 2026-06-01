import { NextRequest, NextResponse } from "next/server"

/**
 * PlayKit-Services API CORS.
 *
 * Auth on this app is Bearer-token only (Clerk JWT / developer token /
 * player token in the `Authorization` header). We do NOT use cookies for
 * cross-origin auth. Therefore CORS does not need an origin allowlist —
 * `Allow-Origin: *` with `Allow-Credentials: false` is correct and safe,
 * and `Authorization` is forwarded fine under wildcard CORS because it's
 * an explicit header, not a credentials-mode token.
 *
 * Previously maintained an `ALLOWED_ORIGINS` list of marketing /
 * dashboard / localhost origins. Dropped — kept producing CORS
 * failures every time a new front-end domain (dashboard.playkit.ai,
 * dashboard-staging.playkit.ai, ...) needed access, with no security
 * upside since auth happens at the Bearer-token check, not at the CORS
 * layer.
 *
 * If a future endpoint genuinely needs cookie-based credentials cross
 * origin (it shouldn't — Bearer is the contract), refactor on that
 * endpoint only; do not reintroduce a project-wide allowlist.
 */
const BASE_CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers':
    'Content-Type, Authorization, X-Requested-With, X-Game-Id, X-Sdk-Type, X-Sdk-Version',
  'Access-Control-Allow-Credentials': 'false',
  // Let clients read our custom response headers (e.g. X-Usage-Characters,
  // X-Audio-Length-Ms, X-Subtitle-Url). Wildcard is valid here because
  // Allow-Credentials is false; matches the Bearer-token, no-allowlist stance.
  'Access-Control-Expose-Headers': '*',
  'Access-Control-Max-Age': '86400', // 24 hours
} as const

/**
 * Returns the standard wildcard CORS header set. The `request` and
 * `allowAll` parameters are kept for source-compatibility with call
 * sites that previously fed them in; both are now ignored.
 */
function getCorsHeaders(
  _request?: NextRequest,
  _allowAll = false,
): Record<string, string> {
  return { ...BASE_CORS_HEADERS }
}

/**
 * 创建包含CORS头的响应
 * @param body - 响应体
 * @param init - 响应初始化选项
 * @param request - NextRequest对象
 * @param allowAll - 是否允许所有来源（不检查ALLOWED_ORIGINS列表）
 */
export function createCorsResponse(
  body?: any,
  init?: ResponseInit,
  request?: NextRequest,
  allowAll = false
): NextResponse {
  const headers = new Headers(init?.headers)

  // 添加CORS头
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

/**
 * 处理preflight OPTIONS请求
 * @param request - NextRequest对象
 * @param allowAll - 是否允许所有来源（不检查ALLOWED_ORIGINS列表）
 */
export function handleCorsOptions(request?: NextRequest, allowAll = false): NextResponse {
  const corsHeaders = getCorsHeaders(request, allowAll)
  return new NextResponse(null, {
    status: 200,
    headers: corsHeaders,
  })
}

/**
 * 为现有响应添加CORS头
 * @param response - NextResponse对象
 * @param request - NextRequest对象
 * @param allowAll - 是否允许所有来源（不检查ALLOWED_ORIGINS列表）
 */
export function addCorsHeaders(response: NextResponse, request?: NextRequest, allowAll = false): NextResponse {
  const corsHeaders = getCorsHeaders(request, allowAll)
  Object.entries(corsHeaders).forEach(([key, value]) => {
    response.headers.set(key, value)
  })
  return response
}

/**
 * 创建带有特定方法的CORS头（用于覆盖默认的Allow-Methods）
 * @param allowedMethods - 允许的HTTP方法列表
 * @param request - NextRequest对象
 * @param allowAll - 是否允许所有来源（不检查ALLOWED_ORIGINS列表）
 */
export function createCorsHeaders(allowedMethods?: string[], request?: NextRequest, allowAll = false): Record<string, string> {
  const headers = getCorsHeaders(request, allowAll)

  if (allowedMethods) {
    headers['Access-Control-Allow-Methods'] = allowedMethods.join(', ')
  }

  return headers
}

/**
 * CORS中间件装饰器 - 用于包装API处理函数
 */
export function withCors<T extends (...args: any[]) => Promise<NextResponse>>(
  handler: T,
  allowedMethods?: string[]
): T {
  return (async (...args: Parameters<T>) => {
    try {
      const response = await handler(...args)

      // 尝试从参数中获取request对象
      const request = args.find(arg => arg && typeof arg === 'object' && 'headers' in arg) as NextRequest | undefined

      // 添加CORS头到响应
      const corsHeaders = createCorsHeaders(allowedMethods, request)
      Object.entries(corsHeaders).forEach(([key, value]) => {
        response.headers.set(key, value)
      })

      return response
    } catch (error) {
      // 确保错误响应也包含CORS头
      console.error('API Handler Error:', error)
      const request = args.find(arg => arg && typeof arg === 'object' && 'headers' in arg) as NextRequest | undefined
      const errorResponse = createCorsResponse(
        { error: 'Internal server error' },
        { status: 500 },
        request
      )
      return errorResponse
    }
  }) as T
}